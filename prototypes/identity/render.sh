#!/bin/sh
# render.sh <light|dark> <w> <h> <spp> <out.jpg> <nine colours, see model.c> [mat]
set -e; m=$1 w=$2 h=$3 n=$4 o=$5; shift 5; clang -O3 -ffast-math -w model.c -o model
P=20; i=0; while [ $i -lt $P ]; do ./model $m $w $h $n $((h*i/P)) $((h*(i+1)/P)) "$@" > part.$o.$(printf %02d $i) & i=$((i+1)); done; wait
cat part.$o.* | python3 -c "
import sys;from PIL import Image
Image.frombytes('RGB',($w,$h),sys.stdin.buffer.read()).save('$o',quality=88)"
rm part.$o.*
