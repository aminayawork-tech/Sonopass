#!/bin/bash
# compose.sh <app.mp4> <cap prefix> <t1> <t2> <t3> <t4> <t5> <out.mp4>
D=$(dirname "$0"); APP=$1; P=$2; OUT=$8
L=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$APP")
ffmpeg -v error -y \
 -loop 1 -t $L -i $D/L_bg.png -i "$APP" -loop 1 -t $L -i $D/L_mask.png -loop 1 -t $L -i $D/L_top.png \
 -loop 1 -t $L -i $D/${P}0.png -loop 1 -t $L -i $D/${P}1.png -loop 1 -t $L -i $D/${P}2.png -loop 1 -t $L -i $D/${P}3.png -loop 1 -t $L -i $D/${P}4.png -loop 1 -t $L -i $D/${P}5.png \
 -loop 1 -t ${9:-3.5} -i $D/L_end.png \
 -filter_complex "\
[2:v]crop=690:1493:195:372,format=gray[m];[1:v]format=rgba[app];[app][m]alphamerge[appm];\
[0:v]fps=30,format=rgba[bg];[bg][appm]overlay=195:372:shortest=1[v1];[v1][3:v]overlay=0:0[v2];\
[v2][4:v]overlay=0:0:enable='between(t,0,$3)'[c0];[c0][5:v]overlay=0:0:enable='between(t,$3,$4)'[c1];\
[c1][6:v]overlay=0:0:enable='between(t,$4,$5)'[c2];[c2][7:v]overlay=0:0:enable='between(t,$5,$6)'[c3];\
[c3][8:v]overlay=0:0:enable='between(t,$6,$7)'[c4];[c4][9:v]overlay=0:0:enable='between(t,$7,60)',format=yuv420p,setsar=1[main];\
[10:v]fps=30,format=yuv420p,setsar=1,fade=t=in:st=0:d=0.35[end];[main][end]concat=n=2:v=1:a=0[out]" \
 -map "[out]" -c:v libx264 -profile:v high -crf 18 -preset slow -r 30 -movflags +faststart "$OUT"
