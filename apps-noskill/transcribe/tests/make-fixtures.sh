#!/bin/bash
# Creates the media fixtures the browser tests use (run from the project root).
set -e
mkdir -p tests/tmp
# 61 s video with the lecture audio (3 recognition windows)
ffmpeg -v error -y -f lavfi -i color=c=0x123456:s=320x180:r=15:d=61 -i public/demos/penguin-lecture.mp3 -t 61 \
  -c:v libx264 -pix_fmt yuv420p -c:a aac -shortest tests/tmp/video.mp4
# 16 kHz wav that Chrome's fake microphone replays
ffmpeg -v error -y -i public/demos/penguin-lecture.mp3 -ac 1 -ar 16000 tests/tmp/mic.wav
echo ok
