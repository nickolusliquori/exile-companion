# A small reader for the Lua data tables Path of Building ships (tree.lua): strings, numbers, booleans and nested tables.
# Enough for data files; it does not run Lua.
import re
TOK=re.compile(r'\s*(?:(--\[\[.*?\]\])|(--[^\n]*)|("(?:\\.|[^"\\])*")|(\'(?:\\.|[^\'\\])*\')|(-?\d+\.?\d*(?:[eE][-+]?\d+)?)|([A-Za-z_]\w*)|(\[\[.*?\]\])|(.))',re.S)
def toks(s):
    for m in TOK.finditer(s):
        c,lc,ds,ss,num,name,ls,ch=m.groups()
        if c or lc: continue
        if ds is not None: yield ("s",bytes(ds[1:-1],"utf-8").decode("unicode_escape").encode("latin-1").decode("utf-8",errors="replace"))
        elif ss is not None: yield ("s",ss[1:-1])
        elif num is not None: yield ("n",float(num) if any(x in num for x in ".eE") else int(num))
        elif name is not None: yield ("id",name)
        elif ls is not None: yield ("s",ls[2:-2])
        elif ch and not ch.isspace(): yield ("p",ch)
def parse(s):
    T=list(toks(s));i=0
    def val():
        nonlocal i
        t,v=T[i]
        if t=="p" and v=="{": return table()
        if t=="p" and v=="-": i+=1;t2,v2=T[i];i+=1;return -v2
        i+=1
        if t=="id":
            return {"true":True,"false":False,"nil":None}.get(v,v)
        return v
    def table():
        nonlocal i
        i+=1;d={};arr=[];
        while not (T[i][0]=="p" and T[i][1]=="}"):
            if T[i]==("p","["):
                i+=1;k=val();i+=1  # ]
                i+=1  # =
                d[k]=val()
            elif T[i][0]=="id" and T[i+1]==("p","="):
                k=T[i][1];i+=2;d[k]=val()
            else:
                arr.append(val())
            if T[i]==("p",",") or T[i]==("p",";"): i+=1
        i+=1
        if arr and not d: return arr
        for j,a in enumerate(arr): d[j+1]=a
        return d
    while T[i]!=("p","{"): i+=1
    return table()
