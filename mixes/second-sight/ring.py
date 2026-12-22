"""Generate a small polyphonic handset chime and the electrical whine of the display."""
import sys, wave
import numpy as np
rate=48000
t=np.arange(11*rate)/rate
ring=float(sys.argv[1])
phase=2*np.pi
x=np.random.default_rng(2004).normal(0,.0008,len(t))
gate=np.clip((t-1.3)/3,0,1)*np.clip((ring+.1-t)*6,0,1)
x+=gate*(.004*np.sin(phase*164.81*t)+.0025*np.sin(phase*329.9*t)+.0018*np.sin(phase*991*t))
for i,n in enumerate([76,83,79,86,83,79,76]):
 for offset,volume in [(0,.095),(.052,.012),(.096,.006)]:
  u=np.maximum(t-ring-i*.116-offset,0)
  a=phase*u*440*2**((n-69)/12)
  env=np.minimum(1,u*560)*np.exp(-u*(7 if i<6 else 4))
  x+=volume*env*(np.sin(a+.6*np.sin(2*a))+.32*np.sin(2*a)+.16*np.sin(3*a)+.4*np.sin(.5*a))
with wave.open(sys.argv[2],'wb') as w:
 w.setparams((1,2,rate,0,'NONE',''))
 w.writeframes((x*32767).astype('<i2').tobytes())
