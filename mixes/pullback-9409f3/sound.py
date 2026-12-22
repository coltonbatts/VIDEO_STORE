import numpy as np, subprocess as sp, sys
from scipy.signal import butter,sosfilt
from scipy.io.wavfile import write
rate=48000
a,b,end=map(int,sys.argv[1:4])
rng=np.random.default_rng(144)
def read(path):
 return np.frombuffer(sp.check_output(['ffmpeg','-v','error','-i',path,'-ac','2','-ar','48000','-f','f32le','-']),'f').reshape(-1,2)
start=(276+b-a)*2000
out=np.zeros(((276+end-a)*2000,2))
out[:start]=read('../../../Dennis-LTX/take-20261220-222441-9409f3/output.mp4')[:start]
t=np.arange(len(out)-start)/rate
def noise(lo,hi):
 n=sosfilt(butter(3,[lo,hi],fs=rate,btype='band',output='sos'),rng.normal(size=len(t)))
 return n/n.std()
def hit(delay,f,d):
 x=np.maximum(0,t-delay)
 return np.sin(6.283*(f*x+4*(1-np.exp(-95*x))))*np.exp(-x/d)
boom=1.15*hit(0,49,.42)+.53*hit(.105,82,.22)+noise(70,390)*.44*np.exp(-t*3)
production=read('burst.mp4')[b*2000:end*2000]
production=np.pad(production,((0,len(t)-len(production)),(0,0)))
production/=max(.015,np.percentile(abs(production),99.8))
crashes=[float(x) for x in sys.argv[4:]]
for c in range(2):
 y=boom+noise(550,10000)*.68*np.exp(-t*28)
 for f in [337,361,703,1004,1433,2158]:
  y+=.105*hit(.003+c*.0004,f,.63)
 for delay in [.115,.146,.215,.39,.42,.66,.89,1.21,1.28]:
  x=t-delay-rng.uniform(0,.007)
  y+=(x>0)*np.exp(-np.maximum(x,0)*19)*(.22*noise(300,5200)+.37*np.sin(6.28*rng.choice([187,231,129,422])*x))
 y+=(noise(90,890)*.13+noise(990,7800)*.063)*(1+.15*noise(2,14))*(1-np.exp(-21*t))
 for impact in crashes:
  x=t-impact
  y+=.68*hit(impact,64,.31)+.16*hit(impact+.035,417,.58)
  y+=(x>0)*np.exp(-np.maximum(x,0)*5)*(.42*noise(100,720)+.19*noise(1600,9500))
  for dt in [.07,.15,.19,.37,.58]:
   y+=.23*hit(impact+dt+rng.uniform(0,.013),rng.choice([124,233,624]),.083)
 y*=.32+.68*np.exp(-t*.75)
 for dt in [.032,.071,.123,.183]:
  k=int(dt*rate)+c*41
  y[k:]+=.16*y[:-k]
 out[start:,c]=.85*np.tanh(y+.64*production[:,c])
out[-600:]*=np.linspace(1,0,600)[:,None]
write('mix.wav',rate,out.astype('f'))
