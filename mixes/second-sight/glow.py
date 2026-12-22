import cv2,numpy as np,sys
v=cv2.VideoCapture(sys.argv[1])
Y,X=np.mgrid[:384,:512].astype('f')
keys=np.array([[0,158,180],[12,158,110],[24,165,88],[36,180,54],[48,180,36],[60,182,28],[72,190,20],[84,191,24],[96,189,33],[108,193,57],[120,195,73],[132,190,88],[144,180,93],[156,174,94],[168,170,98],[180,172,105],[192,179,94],[204,180,90],[240,174,92]])
for i in range(241):
 ok,im=v.read()
 if not ok: break
 x,y=[np.interp(i,keys[:,0],k) for k in keys.T[1:]]
 b,g,r=cv2.split(im.astype('f'))
 w=np.maximum(0,b+r-2*g-60)*np.exp(-((X-x)**2+(Y-y)**2)/1000)
 if w.sum()>400:
  x,y=(w*X).sum()/w.sum(),(w*Y).sum()/w.sum()
 t=i/24
 pulse=np.clip((t-.25)*1.5,0,1)*(.54+.19*np.cos(4*t)+.2*(t>5)+.38*np.exp(-((t-7.16)/.42)**2))
 d=((X-x)**2+(Y-y)**2)/(1+min(1,t/5))**2
 light=pulse*(.92*np.exp(-d/230)+.45*np.exp(-d/1900)+.22*np.exp(-d/9000))
 a=im.astype('f')
 a+=(255-a)*np.minimum(1,light[:,:,None]*np.array([1,.085,.51],dtype='f'))
 sys.stdout.buffer.write(a.astype('uint8').tobytes())
