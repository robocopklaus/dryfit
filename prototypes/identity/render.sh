#!/bin/sh
# render.sh <light|dark> <w> <h> <spp> <out.jpg>
set -e; clang -O3 -ffast-math -w model.c -o model
P=20; i=0; while [ $i -lt $P ]; do ./model $1 $2 $3 $4 $(($3*i/P)) $(($3*(i+1)/P)) > part.$1.$(printf %02d $i) & i=$((i+1)); done; wait
cat part.$1.* | python3 -c "
import sys;from PIL import Image
Image.frombytes('RGB',($2,$3),sys.stdin.buffer.read()).save('$5',quality=88)"
rm part.$1.*
