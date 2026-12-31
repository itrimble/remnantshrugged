# pack_edit.py GAMEDIR WORKDIR: the lines reworded in the plain-English edit, best of three takes each.
# WORKDIR holds need.json, edit_jobs_report.json and takes/. Prints anything a listener should check.
import json,os,re,subprocess,sys
G,W=sys.argv[1:3]; V=G+'/voices'; j=json.load(open(V+'/lines.json')); weak=[]; PITCH={}
rep={d['out']:d for d in json.load(open(W+'/edit_jobs_report.json'))}; need=json.load(open(W+'/need.json'))
T='silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.04,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.2,areverse,loudnorm=I=%s:TP=-1.5:LRA=9,aresample=44100'
voices={x['out']:x['voice'] for x in json.load(open(W+'/edit_jobs.json'))}
for o,d in rep.items(): PITCH.setdefault(voices[o],[]).append(d['f0'])
PITCH={v:sorted(f)[len(f)//2] for v,f in PITCH.items()}
def best(pre):
    t=[d for o,d in rep.items() if re.fullmatch(re.escape(pre)+r'_[123]\.wav',o)]
    if not t: sys.exit('no take of '+pre)
    b=max(t,key=lambda d:(round(min(d['match'],.97),2),-abs(d['f0']-PITCH[voices[d['out']]])))
    if b['match']<.93: weak.append((b['match'],b['out'],b['heard']))
    return W+'/'+b['out']
def enc(srcs,dst,lufs):
    os.makedirs(os.path.dirname(dst),exist_ok=True); n=len(srcs)
    fc=''.join(f'[{i}:a]{T%lufs},apad=pad_dur={0.7 if i<n-1 else 0}[p{i}];' for i in range(n))+''.join(f'[p{i}]' for i in range(n))+f'concat=n={n}:v=0:a=1[o]'
    subprocess.run(['ffmpeg','-v','error','-y',*sum((['-i',s] for s in srcs),[]),'-filter_complex',fc,'-map','[o]','-ar','44100','-ac','1','-b:a','72k','-map_metadata','-1',dst],check=True)
for x in need:
    n=len(x.get('parts') or [0]); d='tape' if n>1 else {'inesm':'varga','wren':'narrator'}.get(x['voice'],x['voice'])
    f=f"{d}/{x['conv']}-{x['node']}-{x['key'][:6]}.mp3"
    enc([best(f"takes/e_{x['key']}_{i}") for i in range(n)],V+'/'+f,-18); j['lines'][x['key']]=f
for v in ('mara','desk'):
    for k in ('hush','secondLook'): enc([best(f'takes/e_wake_{v}_{k}')],f'{V}/barks/{v}_{k}.mp3',-15)
json.dump(j,open(V+'/lines.json','w'),indent=1); print(len(j['lines']),'lines; to check:'); [print(' ',*w) for w in sorted(weak)]
