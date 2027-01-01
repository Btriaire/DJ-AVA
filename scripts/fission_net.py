"""Stem Fission v1-Small for MLX: the encoder and the separator of Meta's reference code (MIT licence, github.com/facebookresearch/stem-fission)
as plain functions over the released weights (convolutions channels-last). Each layer is computed at once, in parts where it is large: memory stays near 1 GB."""
import math
import mlx.core as mx
import mlx.nn as nn

HEAD_DIM = 64
PATCHES = 8
STRIDES = (1, 2, 4, 8, 8, 4, 2, 1)
EPS = 1e-24

def linear(w, p, x):
    # PyTorch Linear on channels-last tensors.
    y = x @ mx.transpose(w[p + ".weight"])
    b = w.get(p + ".bias")
    return y if b is None else y + b

def layer_norm(w, p, x):
    # nn.LayerNorm(dim, eps=1e-5)
    return mx.fast.layer_norm(x, w[p + ".weight"], w.get(p + ".bias"), 1e-5)

def conv1d(w, p, x, stride=1):
    """depthwise, same length (or half of it)"""
    k = w[p + ".weight"]
    return mx.conv1d(x, k, stride=stride, padding=k.shape[1] // 2, groups=x.shape[-1]) + w[p + ".bias"]

def apply_rotary(x, rotary):
    """adjacent pairs turned by the angle of their place"""
    c, s = (r.astype(x.dtype) for r in rotary)
    x0, x1 = x[..., 0::2], x[..., 1::2]
    return mx.stack([x0 * c - x1 * s, x0 * s + x1 * c], axis=-1).reshape(x.shape)

def rotary_table(steps, head_dim, dtype):
    # axial (step, patch) rotary angles -> cos/sin (steps*8, head_dim/2) in float32 then dtype
    freqs = math.pi * mx.power(mx.array(2.0, dtype=mx.float32), mx.linspace(0.0, math.log2(112.0), head_dim // 4))
    t = mx.linspace(-1.0, 1.0, steps)[:, None] * freqs
    p = mx.linspace(-1.0, 1.0, PATCHES)[:, None] * freqs
    a = mx.concatenate([t[:, None, :] + mx.zeros((1, PATCHES, 1)),
                        p[None, :, :] + mx.zeros((steps, 1, 1))], axis=-1)
    a = a.reshape(steps * PATCHES, -1).astype(mx.float32)
    return mx.cos(a).astype(dtype), mx.sin(a).astype(dtype)

def encoder_block(w, p, x, rotary, heads):
    # EncoderBlock: pre-norm attention (+rotary) then SwiGLU FFN, residual
    dim = x.shape[-1]
    head_dim = dim // heads
    h = linear(w, p + ".qkv", layer_norm(w, p + ".attention_norm", x))
    q, k, v = mx.split(h, 3, axis=-1)
    del h
    q = mx.transpose(q.reshape(*q.shape[:-1], heads, head_dim), (0, 2, 1, 3))
    k = mx.transpose(k.reshape(*k.shape[:-1], heads, head_dim), (0, 2, 1, 3))
    v = mx.transpose(v.reshape(*v.shape[:-1], heads, head_dim), (0, 2, 1, 3))
    attn = mx.fast.scaled_dot_product_attention(apply_rotary(q, rotary), apply_rotary(k, rotary), v, scale=head_dim ** -0.5)
    mx.eval(attn)
    del q, k, v
    attn = attn.transpose(0, 2, 1, 3).reshape(*x.shape[:-1], dim)
    x = x + linear(w, p + ".attention_out", attn)
    del attn
    mx.eval(x)
    h = linear(w, p + ".feed_forward_in", layer_norm(w, p + ".feed_forward_norm", x))
    gate, value = mx.split(h, 2, axis=-1)
    h = gate * mx.sigmoid(gate) * value
    del gate, value
    x = x + linear(w, p + ".feed_forward_out", h)
    del h
    mx.eval(x)
    return x

def pool(x):
    """(1, steps * 8, dim) -> (steps, 1024): 128 averages per patch, the patches of a step side by side"""
    return x[0].reshape(-1, PATCHES, 128, x.shape[-1] // 128).astype(mx.float32).mean(-1).reshape(-1, PATCHES * 128).astype(mx.float16)

def encode(w, mel, depth=24, heads=16):
    """log-mel (1, frames, 128) -> what every layer heard (steps, depth + 1, 1024)"""
    x = mx.conv2d(mel[..., None], w["patch_embedding.weight"], stride=(4, 16)) + w["patch_embedding.bias"]
    steps = x.shape[1]
    x = layer_norm(w, "patch_norm", x.reshape(1, steps * PATCHES, -1))
    turn, out = rotary_table(steps, x.shape[-1] // heads, x.dtype), [pool(x)]
    for i in range(depth):
        x = encoder_block(w, f"blocks.{i}", x, turn, heads)
        if i == depth - 1: x = layer_norm(w, "norm", x)
        out.append(pool(x)); mx.eval(out[-1])
    return mx.stack(out, axis=1)

def rotary(length):
    # Float32 RoPE cos/sin for adjacent pairs.
    idx = mx.arange(0, HEAD_DIM, 2, dtype=mx.float32) / HEAD_DIM
    freqs = mx.exp(-mx.log(mx.array(10000.0, dtype=mx.float32)) * idx)
    t = mx.arange(length, dtype=mx.float32)
    angles = mx.expand_dims(t, 1) * mx.expand_dims(freqs, 0)
    return mx.cos(angles), mx.sin(angles)

def attention(w, p, x, rotary):
    # Pre-norm gated axial self-attention.
    xn = mx.fast.rms_norm(x, w[p + ".norm.weight"], EPS)
    B, L, _ = xn.shape
    qkv = linear(w, p + ".qkv", xn)
    heads = qkv.shape[-1] // (3 * HEAD_DIM)
    qkv = mx.transpose(qkv.reshape(B, L, 3, heads, HEAD_DIM), (2, 0, 3, 1, 4))
    q, k, v = qkv[0], qkv[1], qkv[2]
    q, k = apply_rotary(q, rotary), apply_rotary(k, rotary)
    mask = w[p + ".bias"].astype(q.dtype) if p + ".bias" in w else None
    a = mx.fast.scaled_dot_product_attention(q, k, v, scale=HEAD_DIM ** -0.5, mask=mask)
    if p + ".value_gain" in w:
        a = a + w[p + ".value_gain"] * v
    g = linear(w, p + ".gate", xn)
    y = mx.transpose(a, (0, 2, 1, 3)) * mx.expand_dims(mx.sigmoid(g), -1)
    out = linear(w, p + ".out", y.reshape(B, L, heads * HEAD_DIM))
    mx.eval(out)
    return out

def gated_conv(w, p, x):
    # Gated depthwise temporal convolution.
    y = mx.fast.rms_norm(x, w[p + ".norm_in.weight"], EPS)
    y = linear(w, p + ".proj_in", y)
    h = y.shape[-1] // 2
    y = y[..., :h] * mx.sigmoid(y[..., h:])
    y = conv1d(w, p + ".conv", y)
    y = mx.fast.rms_norm(y, w[p + ".norm_out.weight"], EPS)
    y = y * mx.sigmoid(y)
    y = linear(w, p + ".proj_out", y)
    mx.eval(y)
    return y

def block(w, p, x, rotary, conv):
    # Residual transformer block with chunked attention/feed-forward.
    parts = []
    for i in range(0, x.shape[0], 32):
        xc = x[i:i + 32]
        y = xc + attention(w, p + ".attention", xc, rotary)
        mx.eval(y)
        parts.append(y)
    x = mx.concatenate(parts, axis=0)
    del parts
    mx.eval(x)
    if conv:
        x = x + gated_conv(w, p + ".conv", x)
        mx.eval(x)
    parts = []
    for i in range(0, x.shape[0], 32):
        xc = x[i:i + 32]
        ff = mx.fast.rms_norm(xc, w[p + ".feed_forward.0.weight"], EPS)
        ff = linear(w, p + ".feed_forward.1", ff)
        ff = nn.gelu(ff)
        ff = linear(w, p + ".feed_forward.3", ff)
        y = xc + ff
        mx.eval(y)
        parts.append(y)
    y = mx.concatenate(parts, axis=0)
    del parts
    mx.eval(y)
    return mx.fast.rms_norm(y, w[p + ".norm.weight"], EPS)

def axial(w, p, x, time_rotary, band_rotary):
    """along time, then along the bands; x (frames, bands, dim)"""
    x = block(w, p + ".time", x.transpose(1, 0, 2), time_rotary, True).transpose(1, 0, 2)
    return block(w, p + ".band", x, band_rotary, False)

def downsample(w, p, x):
    x = conv1d(w, p + ".conv", x.transpose(1, 0, 2), 2).transpose(1, 0, 2)
    return nn.silu(mx.fast.rms_norm(linear(w, p + ".proj", x), w[p + ".norm.weight"], EPS))

def upsample(w, p, x, skip):
    after = mx.concatenate([x[1:], x[-1:]])
    x = mx.stack([x, (x + after) / 2], axis=1).reshape(-1, *x.shape[1:])
    return x[:skip.shape[0]] + linear(w, p + ".proj", skip)

def conv2d(w, p, x):
    """2D conv channels-last with padding 1 and optional bias."""
    y = mx.conv2d(x, w[p + ".weight"], stride=1, padding=1)
    b = w.get(p + ".bias")
    if b is not None:
        y = y + b
    mx.eval(y)
    return y

def spectral_attention(w, p, x, heads):
    """Spectral attention over (frames, keys, dim), 64 frames at a time."""
    dim = x.shape[-1]
    d = dim // heads
    q = w[p + ".queries"]
    queries = q.shape[1]
    mask = w[p + ".bias"].astype(x.dtype)[None]
    out = []
    for i in range(0, x.shape[0], 64):
        xb = x[i:i + 64]
        kv = linear(w, p + ".key_value", mx.fast.rms_norm(xb, w[p + ".norm.weight"], 1e-6))
        kv = kv.reshape(xb.shape[0], xb.shape[1], heads, 2, d)
        k = kv[:, :, :, 0, :].transpose(0, 2, 1, 3)
        v = kv[:, :, :, 1, :].transpose(0, 2, 1, 3)
        qq = mx.broadcast_to(q.astype(x.dtype)[None], (xb.shape[0], heads, queries, d))
        y = mx.fast.scaled_dot_product_attention(qq, k, v, scale=d ** -0.5, mask=mask)
        y = y.transpose(0, 2, 1, 3).reshape(xb.shape[0], queries, dim)
        y = linear(w, p + ".out", y)
        f = linear(w, p + ".feed_forward_in", mx.fast.rms_norm(y, w[p + ".feed_forward_norm.weight"], 1e-6))
        half = f.shape[-1] // 2
        value = f[..., :half]
        gate = f[..., half:]
        y = y + linear(w, p + ".feed_forward_out", value * (gate * mx.sigmoid(gate)))
        mx.eval(y)
        out.append(y)
        del xb, kv, k, v, qq, f, value, gate, y
    y = mx.concatenate(out, axis=0)
    mx.eval(y)
    return y

def spectral_encoder(w, x):
    x = conv2d(w, "encoder.conv_in", x[None])[0]
    x = mx.fast.rms_norm(x, w["encoder.norm_in.weight"], 1e-6)
    x = spectral_attention(w, "encoder.attention", x, 4)
    x = conv2d(w, "encoder.conv_out", x[None])[0]
    x = mx.fast.rms_norm(x, w["encoder.norm_out.weight"], 1e-6)
    return x

def spectral_decoder(w, x):
    x = conv2d(w, "decoder.conv_in", x[None])[0]
    x = spectral_attention(w, "decoder.attention", x, 4)
    x = conv2d(w, "decoder.conv_out", x[None])[0]
    return x

def adapter(w, p, features):
    layer_weight = w[p + ".layer_weight"]
    layer_bias = w[p + ".layer_bias"]
    x = (features * layer_weight).sum(1) + layer_bias
    x = linear(w, p + ".proj_in", x)
    x = nn.gelu(x)
    x = linear(w, p + ".proj_out", x)
    x = conv1d(w, p + ".conv", x[None])[0]
    return x[:, None, :]

def add_residual(x, r):
    """onto the first frames; the last ones have no encoder features"""
    return x + mx.pad(r, [(0, x.shape[0] - r.shape[0]), (0, 0), (0, 0)])

def masks(w, spectrum, features):
    x = spectral_encoder(w, spectrum)
    x = add_residual(x, adapter(w, "adapters.0", features))
    skips = []
    previous = 1
    for i, s in enumerate(STRIDES):
        if s > previous:
            skips.append(x)
            x = downsample(w, f"downsample.{len(skips)-1}", x)
        elif s < previous:
            skip = skips.pop()
            x = upsample(w, f"upsample.{len(skips)}", x, skip)
        x = axial(w, f"layers.{i}", x, rotary(x.shape[0]), rotary(128))
        x = add_residual(x, adapter(w, f"adapters.{i+1}", features[::s]))
        mx.eval(x)
        previous = s
    return spectral_decoder(w, x)
