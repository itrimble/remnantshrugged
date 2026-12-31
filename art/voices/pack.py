import json,subprocess,os,sys,glob
G=sys.argv[1]; sheet=json.load(open('sheet.json')); lines={}; O=G+'/voices'
A='silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.04,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.25,areverse,loudnorm=I=-18:TP=-2:LRA=9'
for x in sheet:
    fs=[]
    for i in range(len(x['parts'])):
        b=f"takes/{x['key']}_{i}_b201.wav"; fs.append(b if os.path.exists(b) else f"takes/{x['key']}_{i}_a.wav")
    d=x['parts'][0]['voice'] if len(fs)==1 else 'tape'; os.makedirs(f'{O}/{d}',exist_ok=True)
    out=f"{d}/{x['conv']}-{x['node']}-{x['key'][:4]}.mp3"
    inp=sum((['-i',f] for f in fs),[]); fc=''.join(f'[{i}:a]{A},aresample=44100,apad=pad_dur={0.7 if i<len(fs)-1 else 0}[p{i}];' for i in range(len(fs)))+''.join(f'[p{i}]' for i in range(len(fs)))+f'concat=n={len(fs)}:v=0:a=1[o]'
    subprocess.run(['ffmpeg','-v','error','-y',*inp,'-filter_complex',fc,'-map','[o]','-ar','44100','-ac','1','-b:a','72k','-map_metadata','-1',f'{O}/{out}'],check=True)
    assert out not in lines.values(); lines[x['key']]=out
json.dump({'made':'Fish Audio Drama 3, 28 December 2026','lines':dict(sorted(lines.items(),key=lambda k:k[1]))},open(O+'/lines.json','w'),indent=1)
print(len(lines))
