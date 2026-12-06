#!/usr/bin/env python3
"""Compose the PerpLens demo video from captured frames (see scripts/capture.mjs)."""
import os, subprocess, sys, glob

ROOT = os.path.dirname(os.path.abspath(__file__))
FFMPEG = os.path.join(ROOT, "..", "tools", "ffmpeg-extracted", "bin", "ffmpeg.exe")
if not os.path.exists(FFMPEG):
    # try nested dirs from BtbN zip
    cands = glob.glob(os.path.join(ROOT, "..", "tools", "ffmpeg-extracted", "**", "bin", "ffmpeg.exe"), recursive=True)
    if cands: FFMPEG = cands[0]
if not os.path.exists(FFMPEG):
    print("ffmpeg not found", FFMPEG); sys.exit(1)

os.chdir(ROOT)
F = "docs/fonts/consola.ttf"
FB = "docs/fonts/segoeuib.ttf"
crash = sorted(glob.glob("docs/frames/crash_*.png"))
if not crash:
    print("no crash frames"); sys.exit(1)
crash_fps = "9.09"
crash_dur = len(crash) / 9.09

def cap(txt):
    return (f"drawtext=fontfile='{F}':text='{txt}':x=64:y=h-96:fontsize=27:fontcolor=0xE7EEF7:"
            f"box=1:boxcolor=0x07090D@0.78:boxborderw=20")

cap1 = cap("01 | Fragility board - sorted by distance to liquidation")
cap2 = cap("02 | Stress test - crush the market, watch the tripwire")
cap3 = cap("03 | Risk profile - loss room vs a uniform market move")
cap4 = cap("04 | Cascade simulator - where the liquidation walls sit")

d_in, d_s2, d_s3, d_s4, d_s5, d_out = 4.5, 6.0, crash_dur, 6.5, 7.5, 5.0
T = 0.5
offs = []
cum = d_in
for d in (d_s2, d_s3, d_s4, d_s5, d_out):
    offs.append(cum - T)
    cum += d - T

intro = (
    f"drawtext=fontfile='{FB}':text='PerpLens':x=(w-text_w)/2:y=(h/2)-90:fontsize=96:fontcolor=white:"
    f"alpha='if(lt(t,0.7),t/0.7,1)',"
    f"drawtext=fontfile='{F}':text='Liquidation X-ray for Solana perps':x=(w-text_w)/2:y=(h/2)+30:fontsize=34:fontcolor=0x3DDC97:"
    f"alpha='if(lt(t,1.1),max(0,(t-0.4)/0.7),1)',"
    f"drawtext=fontfile='{F}':text='who gets liquidated first?':x=(w-text_w)/2:y=(h/2)+90:fontsize=26:fontcolor=0x8B98A9:"
    f"alpha='if(lt(t,1.5),max(0,(t-0.8)/0.7),1)',fade=t=in:st=0:d=0.5"
)
outro = (
    f"drawtext=fontfile='{FB}':text='PerpLens':x=(w-text_w)/2:y=(h/2)-70:fontsize=72:fontcolor=white,"
    f"drawtext=fontfile='{F}':text='github.com/rahaman786mys/perplens':x=(w-text_w)/2:y=(h/2)+20:fontsize=30:fontcolor=0x3DDC97,"
    f"drawtext=fontfile='{F}':text='live demo - rahaman786mys.github.io/perplens':x=(w-text_w)/2:y=(h/2)+70:fontsize=24:fontcolor=0x8B98A9,"
    f"drawtext=fontfile='{F}':text='open source - MIT':x=(w-text_w)/2:y=(h/2)+120:fontsize=20:fontcolor=0x5A6572,"
    f"fade=t=in:st=0:d=0.5,fade=t=out:st={d_out-0.7}:d=0.7"
)
zoom = lambda d: f"zoompan=z='min(zoom+0.00035,1.09)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={int(d*30)}:s=1920x1080:fps=30"

fc = (
    f"[0:v]{intro}[v0];"
    f"[1:v]scale=1920:1080,{zoom(d_s2)},{cap1}[v1];"
    f"[2:v]scale=1920:1080,fps=30,{cap2}[v2];"
    f"[3:v]scale=1920:1080,{zoom(d_s4)},{cap3}[v3];"
    f"[4:v]scale=1920:1080,{zoom(d_s5)},{cap4}[v4];"
    f"[5:v]{outro}[v5];"
    f"[v0][v1]xfade=transition=fade:duration={T}:offset={offs[0]:.2f}[x1];"
    f"[x1][v2]xfade=transition=fade:duration={T}:offset={offs[1]:.2f}[x2];"
    f"[x2][v3]xfade=transition=fade:duration={T}:offset={offs[2]:.2f}[x3];"
    f"[x3][v4]xfade=transition=fade:duration={T}:offset={offs[3]:.2f}[x4];"
    f"[x4][v5]xfade=transition=fade:duration={T}:offset={offs[4]:.2f}[xv];"
    f"[xv]format=yuv420p[v]"
)

cmd = [
    FFMPEG, "-y",
    "-f", "lavfi", "-t", str(d_in), "-i", "color=c=0x07090D:s=1920x1080:r=30",
    "-loop", "1", "-t", str(d_s2 + 0.5), "-i", "docs/frames/s2_overview.png",
    "-framerate", crash_fps, "-i", "docs/frames/crash_%03d.png",
    "-loop", "1", "-t", str(d_s4 + 0.5), "-i", "docs/frames/s4_account.png",
    "-loop", "1", "-t", str(d_s5 + 0.5), "-i", "docs/frames/s5_cascade.png",
    "-f", "lavfi", "-t", str(d_out), "-i", "color=c=0x07090D:s=1920x1080:r=30",
    "-filter_complex", fc, "-map", "[v]",
    "-c:v", "libx264", "-preset", "medium", "-crf", "19",
    "-movflags", "+faststart", "docs/demo.mp4",
]
print("total duration ~", round(cum + d_out, 1), "s")
res = subprocess.run(cmd, capture_output=True, text=True)
if res.returncode != 0:
    print("FFMPEG FAILED:")
    print("\n".join(res.stderr.splitlines()[-25:]))
    sys.exit(1)
print("wrote docs/demo.mp4")
