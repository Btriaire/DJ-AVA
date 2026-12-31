#!/bin/zsh
# Measures every sound of the synthesizers in four parts at once and writes lib/vstTrim.ts. Same result as: npx tsx scripts/check-vst.ts trim
cd "${0:h}/.." && D=$(mktemp -d) && T=${TSX:-npx tsx}
for i in 0 1 2 3; do SHARD=$i/4 TRIM_OUT=$D/$i.json ${=T} scripts/check-vst.ts trim > $D/$i.log 2>&1 & done; wait
node -e 'const fs=require("fs"),d=process.argv[1],t=Object.assign({},...[0,1,2,3].map(i=>JSON.parse(fs.readFileSync(d+"/"+i+".json","utf8"))));const old=fs.readFileSync("lib/vstTrim.ts","utf8");fs.writeFileSync("lib/vstTrim.ts",old.slice(0,old.indexOf("= {"))+"= "+JSON.stringify(t).replace(/,/g,", ").replace(/:/g,": ")+";\n");console.log(Object.keys(t).length,"sounds measured")' $D
