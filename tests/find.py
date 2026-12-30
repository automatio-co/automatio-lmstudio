import os,sys
root=os.path.expanduser('~/.lmstudio')
for d,_,fs in os.walk(root):
  if 'backends' in d or '/models' in d: continue
  for f in fs:
    p=os.path.join(d,f)
    try: s=open(p,'rb').read()
    except OSError: continue
    for word,b,a in ((b'logIncomingTokens',500,1500),(b'server configuration allows plugin usage',2500,200)):
      i=-1; n=0
      while n<4:
        i=s.find(word,i+1)
        if i<0: break
        n+=1; print('==',p,len(s),word.decode(),i); print(s[max(0,i-b):i+a].decode('latin1').replace('\n',' '))
