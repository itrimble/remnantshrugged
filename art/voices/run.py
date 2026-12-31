# Runs inside the sealed box: starts the voice server on its private loopback, speaks the jobs, stops it.
import json,subprocess,sys,time,urllib.request,os
jobs=json.load(open(sys.argv[1])); voices=sys.argv[2:]
cmd=["/src/speech.cpp/build-vk/speech","serve","/models/Drama-35B-A3B-v3-Q4_0_ROCMFP4.gguf","--port","8080"]
for v in voices: cmd+=["--add-voice",v]
log=open("/work/server.log","w"); t0=time.time(); p=subprocess.Popen(cmd,stdout=log,stderr=log)
try:
  while True:
    if p.poll() is not None: sys.exit("server stopped: "+open("/work/server.log").read()[-1500:])
    try: urllib.request.urlopen("http://127.0.0.1:8080/health",timeout=2); break
    except Exception: time.sleep(1)
    if time.time()-t0>600: sys.exit("load timed out")
  print("loaded in %.0fs"%(time.time()-t0),flush=True)
  for j in jobs:
    out="/work/"+j["out"]
    if os.path.exists(out): continue
    os.makedirs(os.path.dirname(out),exist_ok=True)
    body={"model":"drama-3","input":j["text"],"voice":j.get("voice","none"),"seed":j["seed"],"response_format":"wav"}
    t=time.time()
    try:
      d=urllib.request.urlopen(urllib.request.Request("http://127.0.0.1:8080/v1/audio/speech",json.dumps(body).encode(),{"Content-Type":"application/json"}),timeout=300).read()
      open(out,"wb").write(d); print(j["out"],"%.1fs for %.1fs of speech"%(time.time()-t,(len(d)-44)/88200),flush=True)
    except urllib.error.HTTPError as e: print("FAILED",j["out"],e.code,e.read()[:400],flush=True)
finally: p.terminate(); p.wait(30)
