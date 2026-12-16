import {useEffect,useRef,useState} from 'react'
import {CheckCircle2,Download,ExternalLink,LockKeyhole,RefreshCw} from 'lucide-react'
import {localBatch} from './batches'

type Result = {
  state:'new'|'expired'|'creating'|'pending'|'paid'|'revoked'|'paused'
  reference?:string; expires?:number; url?:string
}
type Batch = Awaited<ReturnType<typeof localBatch>>
type Props={file:File;column:number;sep:string;count:number;zip:Blob;accepted:boolean;onDownload:()=>void}

async function request(action:'start'|'status',batch:string):Promise<Result>{
  const response=await fetch('/api/payments/'+action,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({batch}),
    signal:AbortSignal.timeout(20000),cache:'no-store',redirect:'error'
  })
  if(!response.ok)throw Error('unavailable')
  return response.json()
}

export function Checkout({file,column,sep,count,zip,accepted,onDownload}:Props){
  const [result,setResult]=useState<Result>()
  const [batch,setBatch]=useState<Batch>()
  const [working,setWorking]=useState(false)
  const [message,setMessage]=useState('')
  const [started,setStarted]=useState(0)
  const [retry,setRetry]=useState(0)
  const [downloaded,setDownloaded]=useState(false)
  const lock=useRef(false)
  const alive=useRef(true)
  const state=result?.state
  const paid=state==='paid'
  const waiting=state==='pending'||state==='creating'
  const isTest=import.meta.env.VITE_CHECKOUT==='test'

  async function sync(current:Batch,action:'start'|'status',download=false,popup?:Window|null){
    if(lock.current)return
    lock.current=true
    const manual=action==='start'||download
    if(manual)setWorking(true)
    try{
      const next=await request(action,current.id)
      if(!alive.current){popup?.close();return}
      setResult(next)
      setMessage('')
      if(next.state==='paid'&&next.expires){
        void current.remember(next.expires).catch(()=>{})
        if(download){
          const a=document.createElement('a')
          const url=URL.createObjectURL(zip)
          a.href=url
          a.download='yepmix-split.zip'
          a.click()
          setTimeout(()=>URL.revokeObjectURL(url),60000)
          setDownloaded(true)
          onDownload()
        }
      }
      if(popup&&!popup.closed&&next.url)popup.location.replace(next.url)
      else popup?.close()
    }catch{
      popup?.close()
      if(alive.current)setMessage('Could not confirm your order. Check your connection and try again in this browser.')
    }finally{
      lock.current=false
      if(alive.current)setWorking(false)
    }
  }

  useEffect(()=>{
    alive.current=true
    let ignore=false
    setMessage('')
    localBatch(file,sep,column).then(current=>{
      if(ignore)return
      setBatch(current)
      setStarted(Date.now())
      void sync(current,'status')
    }).catch(()=>{
      if(!ignore)setMessage('Enable browser storage to recover your order before you pay.')
    })
    return ()=>{ignore=true;alive.current=false}
  },[file,sep,column,retry])

  useEffect(()=>{
    if(state!=='pending'||!batch||!started)return
    const refresh=()=>{
      if(Date.now()-started>=60000){ setStarted(0);return }
      if(!document.hidden)void sync(batch,'status')
    }
    const timer=setInterval(refresh,3000)
    window.addEventListener('focus',refresh)
    return ()=>{clearInterval(timer);window.removeEventListener('focus',refresh)}
  },[state,batch,started])

  function check(){
    if(!batch){setRetry(v=>v+1);return}
    setStarted(Date.now())
    void sync(batch,'status')
  }
  function start(){
    if(!batch||lock.current||!accepted)return
    const popup=window.open('about:blank','_blank')
    if(popup){
      popup.opener=null
      popup.document.title='YepMix'
      popup.document.body.textContent='Opening secure checkout…'
    }
    setStarted(Date.now())
    void sync(batch,'start',false,popup)
  }
  return <section className="checkout" aria-label="Batch checkout">
    <div className="purchase">
      <div aria-live="polite">
        <strong>{paid?<CheckCircle2 size={20}/>:<LockKeyhole size={18}/>}
        {paid?'Your ZIP is ready':waiting?(started?'Waiting for payment':'Still confirming payment'):
          state==='revoked'?'Download access withdrawn':state==='paused'?'Checkout is paused':
          'Unlock '+count+' files · $3.99 per batch'}</strong>
        <p>{paid?'Payment confirmed. Download this batch again in this browser for 24 hours after payment.':
          waiting?'Finish checkout in the Creem tab. If it closed, resume the same order.':
          state==='revoked'?'This payment was refunded or disputed.':
          state==='paused'?'New payments are unavailable. Check again later.':
          state==='expired'?'The previous order expired. A new checkout is required.':
          'One payment for this ZIP. No subscription. Your file stays in your browser.'}</p>
      </div>
      <div className="payActions">
        {paid&&batch?<button className="btn primary" disabled={!accepted||working} onClick={()=>void sync(batch,'status',true)}>
          <Download/>{downloaded?'Download again':'Download ZIP'}</button>:
        waiting&&result?.url&&accepted?<a className="btn primary" href={result.url} target="_blank" rel="noreferrer">Resume checkout <ExternalLink size={16}/></a>:
        (state==='new'||state==='expired'||state==='creating')&&<button className="btn primary" disabled={!accepted||working} onClick={start}>
          {working?'Opening checkout…':state==='creating'?'Resume checkout':isTest?'Test payment · $3.99':'Pay $3.99'} <ExternalLink size={16}/></button>}
        {(waiting||message||state==='paused')&&<button className="link" disabled={working} onClick={check}><RefreshCw size={14}/>Check again</button>}
      </div>
    </div>
    {message&&<p className="payError" role="alert">{message}</p>}
    {!result&&!message&&<p>Checking for an existing order…</p>}
    {result?.reference&&<p className="reference">Order reference · {result.reference}</p>}
    {!paid&&state!=='revoked'&&<p className="recovery">Keep this tab open. To restore a purchase, reselect the same file, delimiter and column here. Changing any of them starts a different batch.</p>}
  </section>
}
