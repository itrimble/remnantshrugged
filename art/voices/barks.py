import json
c={'gm':("[hard, urgent British man in his thirties, a soldier shouting, rough voice]","Halt! Harbour Guard! Stand where you are and show me your hands. I won't tell you again."),
'gf':("[hard, urgent British woman in her thirties, a soldier shouting, firm voice]","Halt! Harbour Guard! Stand where you are and show me your hands. I won't tell you again."),
'cm':("[frightened British man in his forties, dock worker, breathless, panicking]","Oh God. Oh God, somebody help. Get back, get away from there. Please, I've got a family."),
'cf':("[frightened British woman in her thirties, dock worker, breathless, panicking]","Oh God. Oh God, somebody help. Get back, get away from there. Please, I've got a family.")}
json.dump(c,open('bark_cast.json','w'))
json.dump([dict(out=f"cast/{k}_{s}.wav",text=f"{d} {t}",seed=s) for k,(d,t) in c.items() for s in(1,2,3)],open('bark_cast_jobs.json','w'))
crowd=[('run','[screaming]',"She's got a gun! Run!"),('shot','[horrified, shouting]',"She shot them! She just shot them!"),('down','[shouting]',"Get down! Get down!"),('beg','[crying, pleading]',"Please. Please don't."),('saw','[terrified whisper]',"I didn't see anything. I swear I didn't."),('help','[screaming]',"Somebody's dead! Get the Guard!")]
guard=[('drop','[shouting an order]',"Drop the weapon! Drop it, now!"),('radio','[urgent, into a radio]',"Shots fired. Somebody's down. Send everyone you've got."),('her','[shouting]',"That's her! That's the adjuster!"),('dead','[furious]',"Somebody's dead because of you. You're not walking out of here.")]
named=[('mara','saw','[quiet, cold]',"I saw that. Everyone on this landing saw that."),('mara','again','[cold]',"Put that away before you speak to me."),
('nadia','saw','[frightened, angry]',"Stay away from me. I watched you do it."),('nadia','again','[angry]',"I've got nothing to say to you."),
('kestrel','saw','[grim, furious]',"I heard what you did. Nobody who does that walks through my post."),('kestrel','again','[shouting]',"Guns up! She's a killer!"),
('vance','saw','[terrified]',"I heard the shots. Please. Don't come any closer."),('vance','again','[terrified]',"I won't tell anyone. Just go."),
('oake','saw','[hushed, horrified]',"There's blood on you. They can all see it."),('oake','pass','[low, shaking with anger]',"Take the pass. Take it, and get out of here."),('oake','again','[low, bitter]',"We have nothing for you here."),
('osei','saw','[shouting, horrified]',"Sarge! She's killed somebody!"),('osei','again','[shaken]',"Don't. Just don't."),
('desk','death','[bright, professional]',"Miz Varga, this is the Solis desk. We have a death on your route with no claim attached. We've had to tell the Guard where you are."),
('desk','more','[bright, professional]',"That's another one, Miz Varga. Your licence is suspended. Calder will not be covering this."),]
J=[]
for v,rows in(('cm',crowd),('cf',crowd),('gm',guard),('gf',guard)):
    for n,cue,t in rows: J.append((v,n,cue,t))
J+=named
json.dump([dict(out=f"takes/bark_{v}_{n}_{s}.wav",text=f"{c} {t}",voice=v,seed=s) for v,n,c,t in J for s in(1,2)],open('barks.json','w')); print(len(J))
