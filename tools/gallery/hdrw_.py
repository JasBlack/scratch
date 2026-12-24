import numpy as np
def rle(ch):
    o=bytearray();n=len(ch);i=0
    while i<n:
        j=i
        while j<n and j-i<127 and ch[j]==ch[i]:j+=1
        if j-i>=4:o+=bytes((128+j-i,ch[i]));i=j;continue
        k=i
        while k<n and k-i<128 and not(k+3<n and ch[k]==ch[k+1]==ch[k+2]==ch[k+3]):k+=1
        o+=bytes((k-i,))+bytes(ch[i:k]);i=k
    return o
def write(p,a):
    h,w,_=a.shape;m=a.max(-1);f,e=np.frexp(m);s=np.where(m>1e-32,f*256/np.maximum(m,1e-32),0);R=np.zeros((h,w,4),np.uint8);R[...,:3]=(a*s[...,None]).clip(0,255);R[...,3]=np.where(m>1e-32,e+128,0)
    b=bytearray(b'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n'+f'-Y {h} +X {w}\n'.encode())
    for y in range(h):
        b+=bytes((2,2,w>>8,w&255))
        for c in range(4):b+=rle(R[y,:,c].tolist())
    open(p,'wb').write(b)
