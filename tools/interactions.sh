#!/bin/bash
set -u
cd "$(dirname "$0")/.."
mkdir -p .local/qa
result=0
for job in "drag-test verify-drag" "zoom-test verify-zoom" "focus-test verify-focus" "focus-test verify-mobile DAL2702&t=170&sun=day&view=front phone" "hangar-qa verify-library" "zoom-aim verify-aim" "pan-test verify-pan" "ui-test" "ui-test --phone";do
 read -r -a pieces <<< "$job"
 name=${pieces[1]:-desktop}
 log=".local/qa/check-${pieces[0]}-$name.log"
 echo "Started $job"
 if node "tools/${pieces[0]}.mjs" "${pieces[@]:1}" >"$log" 2>&1;then echo "PASS $job";else echo "FAIL $job";tail -c 422 "$log";result=1;fi
done
exit "$result"
