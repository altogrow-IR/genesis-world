set -e
for s in Eden Sea Sky; do
npm run sim -- "$s" 1000 >"evidence/$s.log"
tail -1 "evidence/$s.log"
done
npm run sim -- mass 5 1000 2 1 500 >evidence/load.log
tail -1 evidence/load.log
