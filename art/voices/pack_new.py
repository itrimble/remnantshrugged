# pack_new.py GAMEDIR: the man's reworded lines, new shouts, guard alerts and cries, and better takes of five old lines (run from the folder holding narr_jobs_report.json, man.json and takes/)
import json,re,sys
V=sys.argv[1]+'/voices'
rep={d['out']:d for d in json.load(open('new/reports/narr_jobs_report.json'))}
import subprocess,os
T='silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.02,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.12,areverse'
def enc(o,dst,lufs,cap=None):
    os.makedirs(os.path.dirname(dst),exist_ok=True)
    f=T+(f',atrim=0:{cap},afade=t=out:st={cap-.25}:d=0.25' if cap else '')+f',loudnorm=I={lufs}:TP=-1.5:LRA=9'
    subprocess.run(['ffmpeg','-v','error','-y','-i','new/'+o,'-af',f,'-ar','44100','-ac','1','-b:a','72k','-map_metadata','-1',dst],check=True)
j=json.load(open(V+'/lines.json')); weak=[]
def best(pre,lo=0,hi=99):
    t=[d for o,d in rep.items() if re.fullmatch(re.escape(pre)+r'_[123]\.wav',o) and lo<=d['sec']<=hi]
    if not t: return None
    f=sorted(d['f0'] for d in t)[len(t)//2]
    return max(t,key=lambda d:(round(min(d['match'],.97),2),-abs(d['f0']-f)))
for x in json.load(open('man.json')):
    b=best('takes/m_'+x['key']); 
    if not b: weak.append((x['key'],'NO TAKE')); continue
    enc(b['out'],V+'/'+x['file'],-18); j['lines'][x['key']]=x['file']; j['lines'].pop(x['old'],None) if x['old']!=x['key'] else 0
    if b['match']<.9: weak.append((b['match'],x['text'],b['heard']))
names=sorted({re.sub(r'_[123]\.wav$','',o)[9:] for o in rep if o.startswith('takes/mb_')})
for n in names:
    cry=re.search(r'_(pain|death)\d$',n)
    b=best('takes/mb_'+n,.8,(2.6 if 'pain' in n else 5) if cry else 99)
    if not b: weak.append((n,'no usable take')); continue
    f=f'barks/{n}.mp3'; enc(b['out'],V+'/'+f,-15,(1.3 if 'pain' in n else 3) if cry else None); j['barks'][n]=f
    if not cry and b['match']<.9: weak.append((n,b['match'],b['heard']))
for k in ('cc8e45','108ec7','55e752','fb4296'):
    o=[d for p,d in rep.items() if p.startswith('takes/inesm_'+k)]; b=max(o,key=lambda d:(d['match'],-d['sec'])); f=next(q for q in j['lines'].values() if k in q); weak.append(('retake, not used unless better',f,b['match'],b['heard']))
json.dump(j,open(V+'/lines.json','w'),indent=1); print(len(j['lines']),'lines',len(j['barks']),'shouts'); [print(' ',w) for w in weak]
