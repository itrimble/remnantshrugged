# pack2.py GAMEDIR MANDIR: best take of each of Varga's lines and of each shout, into the game
import json,subprocess,os,sys
G,MAN=sys.argv[1:3]; V=G+'/voices'; J=lambda f:json.load(open(f))
rep={d['out']:d for f in ('ines_jobs','barks') for d in J(f+'_report.json')}
A='silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.04,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.2,areverse,loudnorm=I=%s:TP=-1.5:LRA=9'
def enc(src,dst,lufs=-18):
    os.makedirs(os.path.dirname(dst),exist_ok=True)
    subprocess.run(['ffmpeg','-v','error','-y','-i',src,'-af',A%lufs,'-ar','44100','-ac','1','-b:a','72k','-map_metadata','-1',dst],check=True)
def best(outs,pitch=None):
    c=[rep[o] for o in outs if o in rep]
    return max(c,key=lambda d:(round(min(d['match'],.97),2),-abs(d['f0']-(pitch or d['f0'])),-d['sec']))
j=J(V+'/lines.json'); weak=[]
for x in J('ines.json'):
    k=x['key']; b=best([f'takes/inesf_{k}_{s}.wav' for s in (1,2)],151); f=f"ines/{x['conv']}-{x['node']}-{k[:6]}.mp3"
    if b['match']<.9: weak.append((b['match'],x['text'],b['heard']))
    enc(b['out'],V+'/'+f); j['lines'][k]=f
    m=f'takes/inesm_{k}_1.wav'
    enc(m,MAN+'/'+f)
    if rep[m]['match']<.9: weak.append(('man',rep[m]['match'],x['text'],rep[m]['heard']))
by={}
for x in J('barks.json'): by.setdefault(x['out'][11:].rsplit('_',1)[0],[]).append(x)
j['barks']={}
for n,xs in sorted(by.items()):
    b=best([x['out'] for x in xs]); f=f'barks/{n}.mp3'; enc(b['out'],V+'/'+f,-15); j['barks'][n]=f
    if b['match']<.8: weak.append((b['match'],xs[0]['text'],b['heard']))
json.dump(j,open(V+'/lines.json','w'),indent=1)
print(len(j['lines']),'lines',len(j['barks']),'shouts; weak:'); [print(' ',w) for w in weak]
