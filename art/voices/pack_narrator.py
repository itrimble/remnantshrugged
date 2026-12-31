# pack_narrator.py GAMEDIR: best take of each narrated line, wake line and missing answer, added to the game's voices
import json,subprocess,os,sys
V=sys.argv[1]+'/voices'; J=lambda f:json.load(open(f))
rep={d['out']:d for d in J('narr_jobs_report.json')}
A='silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.04,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.2,areverse,loudnorm=I=%s:TP=-1.5:LRA=9'
def enc(src,dst,lufs):
    os.makedirs(os.path.dirname(dst),exist_ok=True)
    subprocess.run(['ffmpeg','-v','error','-y','-i',src,'-af',A%lufs,'-ar','44100','-ac','1','-b:a','72k','-map_metadata','-1',dst],check=True)
L=J('narrator.json'); j=J(V+'/lines.json'); weak=[]; c=[rep[o] for x in L if x['voice']=='wren' for o in (f"takes/n_{x['key']}_1.wav",f"takes/n_{x['key']}_2.wav") if o in rep]
mid=sorted(d['f0'] for d in c)[len(c)//2]
for x in L:
    k=x.get('key') or 'wake_'+x['bark']; t=[rep[o] for o in (f'takes/n_{k}_1.wav',f'takes/n_{k}_2.wav') if o in rep]
    if not t: weak.append((0,k,x['text'],'NO TAKE')); continue
    want=mid if x['voice']=='wren' else None
    b=max(t,key=lambda d:(round(min(d['match'],.97),2),-abs(d['f0']-(want or d['f0'])),-d['sec']))
    if b['match']<.9: weak.append((b['match'],k,x['text'],b['heard']))
    if 'bark' in x: f=f"barks/{x['bark']}.mp3"; enc(b['out'],V+'/'+f,-15); j['barks'][x['bark']]=f
    else: f=('missing/' if x['file']=='missing' else 'narrator/')+k+'.mp3'; enc(b['out'],V+'/'+f,-18); j['lines'][k]=f
json.dump(j,open(V+'/lines.json','w'),indent=1)
print(len(j['lines']),'lines',len(j['barks']),'shouts, narrator pitch',mid,'; weak:'); [print(' ',w) for w in weak]
