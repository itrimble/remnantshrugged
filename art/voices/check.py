# check.py jobs.json : hears each take with Whisper, scores it against its words, measures pitch, length and loudness.
import json,sys,re,subprocess,os,wave,difflib
import numpy as np
W=os.path.expanduser("~/.local/src/whisper.cpp/build-rocm7.2.4/bin/whisper-cli"); M=os.path.expanduser("~/models/media/whisper.cpp-ggml/ggml-large-v3-turbo.bin")
jobs=json.load(open(sys.argv[1])); os.makedirs("asr",exist_ok=True); files=[]
for j in jobs:
    if not os.path.exists(j["out"]): print("MISSING",j["out"]); continue
    f="asr/"+j["out"].replace("/","_"); subprocess.run(["ffmpeg","-v","error","-y","-i",j["out"],"-ar","16000","-ac","1",f],check=True); files.append((j,f))
for i in range(0,len(files),40):
    r=subprocess.run([W,"-m",M,"-l","en","-nt","-otxt","-np"]+[f for _,f in files[i:i+40]],capture_output=True,text=True)
    if r.returncode: print(r.stderr[-800:]); sys.exit(1)
N={"zero":"0","one":"1","two":"2","three":"3","four":"4","five":"5","six":"6","seven":"7","eight":"8","nine":"9","ten":"10","miz":"ms","oh":"0"}
def norm(t):
    t=re.sub(r"\[[^\]]*\]|\([^)]*\)|<[^>]*>"," ",t.lower()).replace("’","'"); return [N.get(w,w) for w in re.findall(r"[a-z']+|\d",t)]
def f0(x,sr=16000):
    v=[]
    for s in range(0,len(x)-1024,800):
        w=x[s:s+1024]-x[s:s+1024].mean()
        if np.sqrt((w**2).mean())<.02: continue
        c=np.correlate(w,w,"full")[1023:]; a,b=sr//350,sr//65; k=a+int(c[a:b].argmax())
        if c[k]>.45*c[0]: v.append(sr/k)
    return np.median(v) if v else 0
out=[]
for j,f in files:
    h=open(f+".txt").read().strip(); a,b=norm(j["text"]),norm(h)
    r=difflib.SequenceMatcher(None,"".join(a),"".join(b),autojunk=False).ratio()
    x=np.frombuffer(wave.open(f).readframes(1<<30),"<i2")/32768
    loud=np.abs(x)>.012; idx=np.flatnonzero(loud); lead=idx[0]/16000 if len(idx) else 0
    d=dict(out=j["out"],match=round(r,3),sec=round(len(x)/16000,1),f0=round(float(f0(x))),cps=round(len(" ".join(a))/max(.1,len(x)/16000),1),lead=round(lead,2),heard=h); out.append(d)
    print(f'{d["match"]:.2f} {d["sec"]:5.1f}s {d["f0"]:4d}Hz {d["cps"]:4.1f}c/s {d["out"]}'+("" if r>.93 else "  HEARD: "+h[:160]))
json.dump(out,open(sys.argv[1].replace(".json","_report.json"),"w"))
