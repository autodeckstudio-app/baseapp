cd /work/cars; IFS=: read job car pre pn <<< "$1"; [ -n "$pn" ] && export PN=$pn; K=1.3; [ $job = cut ] && K=1.6; [ $job = cover ] && K=1; export K
t=$(date +%s)
case $job in
 pic) bl/bin/python stage.py $car $pre 20 pic > stage/$pre.pic.log 2>&1; grep -E "^OK|Error" stage/$pre.pic.log;;
 svc) bl/bin/python closeups.py $car $pre 20 > stage/$pre.svc.log 2>&1; grep -E "^OK|Error" stage/$pre.svc.log;;
 cover) bl/bin/python stage.py $car $pre 14 cover > stage/$pre.cv.log 2>&1; grep -E "^OK|Error" stage/$pre.cv.log;;
 cut) bl/bin/python render.py $car $pre 28 three,side,top > fleet/$pre.log 2>&1; grep -E "^OK|Error" fleet/$pre.log;;
esac
for f in stage/${pre}_*.png fleet/${pre}_*_[wb].png; do [ -f $f ] && head -c4 $f | xxd -p | grep -q 762f3101 && mv $f ${f%.png}.exr; done
echo "$1 $(( $(date +%s)-t ))s"
