# pack_wake.py GAMEDIR WORKDIR: the second wording of two implant messages, best of three takes each.
# WORKDIR holds wake2_jobs_report.json and the takes. The pitch is each voice's usual one, from the plain-English edit.
import json,os,re,subprocess,sys
G,W=sys.argv[1:3]; V=G+'/voices'; j=json.load(open(V+'/lines.json')); rep=json.load(open(W+'/wake2_jobs_report.json'))
PITCH={'mara':float(sys.argv[3]),'desk':float(sys.argv[4])}
T='silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.04,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.2,areverse,loudnorm=I=-15:TP=-1.5:LRA=9,aresample=44100'
for v in PITCH:
    for k in ('mend_well','steady_plain'):
        t=[d for d in rep if re.fullmatch(f'takes/w_{v}_{k}_[123]\\.wav',d['out'])]; b=max(t,key=lambda d:(round(min(d['match'],.97),2),-abs(d['f0']-PITCH[v])))
        subprocess.run(['ffmpeg','-v','error','-y','-i',W+'/'+os.path.basename(b['out']),'-af',T,'-ar','44100','-ac','1','-b:a','72k','-map_metadata','-1',f'{V}/barks/{v}_{k}.mp3'],check=True)
        j['barks'][f'{v}_{k}']=f'barks/{v}_{k}.mp3'; print(b['out'],b['match'],b['f0'],'CHECK '+b['heard'] if b['match']<.93 else '')
json.dump(j,open(V+'/lines.json','w'),indent=1)
