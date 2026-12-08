'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {windowsEnvironment}=require('../lib/windows-environment.cjs');

module.exports=async function peekAcceptance({page,application,check,until,fixtureCommand,fixtureState}){
 const initial=await page.evaluate(()=>window.clipboardLine.state());
 const previousSettings={captureImages:initial.settings.captureImages,openAfterScreenshot:initial.settings.openAfterScreenshot};
 const createdIds=[];
 let restoredStartDrag=null,restoredIgnoreMouseEvents=null;

 const movePhysicalPointer=async point=>{
  const screenPoint=await application.evaluate(({screen},pt)=>{
   const bounds=global.__clipboardLineTest.getWindow().getBounds();
   return screen.dipToScreenPoint({x:Math.round(bounds.x+pt.x),y:Math.round(bounds.y+pt.y)});
  },point);
  const ps=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
  const script=`Add-Type -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetCursorPos(int x,int y);' -Name Win32Cursor -Namespace ClipBoardLineTest; [void][ClipBoardLineTest.Win32Cursor]::SetCursorPos(${Math.round(screenPoint.x)},${Math.round(screenPoint.y)})`;
  execFileSync(ps,['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')],{windowsHide:true,env:windowsEnvironment()});
 };

 const movePointer=async point=>{
  await movePhysicalPointer(point);
  await page.mouse.move(point.x,point.y);
 };

 const safeBackdropPoint=()=>page.evaluate(()=>{
  const targetSelector='.card,.shelf-head,.search-hud,.search-summary,.dialog';
  const candidates=[
   {x:4,y:Math.max(0,innerHeight-4)},
   {x:Math.max(0,innerWidth-4),y:Math.max(0,innerHeight-4)},
   {x:Math.round(innerWidth/2),y:Math.max(0,innerHeight-8)}
  ];
  for(const point of candidates){
   if(!document.elementFromPoint(point.x,point.y)?.closest?.(targetSelector))return point;
  }
  return candidates[0];
 });

 const readPeekStatus=async()=>{
  const main=await application.evaluate(()=>{
   const h=global.__clipboardLineTest,win=h.getWindow(),st=h.state(),ps=h.getPeekState();
   return{visible:win.isVisible(),focused:win.isFocused(),stateVisible:st.windowVisible,peeking:st.peeking,peek:ps};
  });
  const hovered=await page.evaluate(()=>[...document.querySelectorAll('.card:hover,.shelf-head:hover,.search-hud:hover,.search-summary:hover,.dialog:hover')].map(node=>node.className)).catch(()=>null);
  return{...main,hovered};
 };

 const makePngDataUrl=(label,fill)=>page.evaluate(({label,fill})=>{
  const canvas=document.createElement('canvas');
  canvas.width=320;
  canvas.height=120;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle=fill;
  ctx.fillRect(0,0,320,120);
  ctx.fillStyle='#111111';
  ctx.font='bold 24px Arial';
  ctx.fillText(label,16,70);
  return canvas.toDataURL('image/png');
 },{label,fill});

 const capturePngFromClipboard=async(label,fill,{expectReveal=true}={})=>{
  const existingIds=await application.evaluate(()=>global.__clipboardLineTest.store.data.items.filter(item=>item.kind==='image'&&!item.trashedAt).map(item=>item.id));
  const existingSet=new Set(existingIds);
  const dataUrl=await makePngDataUrl(label,fill);
  await application.evaluate(async({clipboard,ClipboardItem,nativeImage},value)=>{
   const image=nativeImage.createFromDataURL(value);
   await clipboard.write([new ClipboardItem({'image/png':new Blob([image.toPNG()],{type:'image/png'})})]);
   await global.__clipboardLineTest.readClipboard();
  },dataUrl);
  const inserted=await until(
   ()=>application.evaluate(()=>global.__clipboardLineTest.store.data.items.filter(item=>item.kind==='image'&&!item.trashedAt).map(item=>item.id)),
   ids=>ids.some(id=>!existingSet.has(id))
  );
  const newId=inserted.find(id=>!existingSet.has(id));
  assert.ok(newId,'Clipboard image capture must create a new library item');
  createdIds.push(newId);
  if(expectReveal){
   await until(
    ()=>application.evaluate(()=>{
     const h=global.__clipboardLineTest,win=h.getWindow(),st=h.state(),ps=h.getPeekState();
     return{visible:win.isVisible(),focused:win.isFocused(),stateVisible:st.windowVisible,peeking:st.peeking,peek:ps};
    }),
    value=>value.visible&&!value.focused&&value.stateVisible&&value.peeking&&value.peek.active
   );
  }
  return newId;
 };

 const prepareClosedWithFixture=async()=>{
  const visibleBefore=await application.evaluate(()=>global.__clipboardLineTest.getWindow().isVisible());
  if(!visibleBefore){
   await application.evaluate(()=>global.__clipboardLineTest.command('show'));
   await until(readPeekStatus,value=>value.visible&&value.stateVisible);
  }
  const backdrop=await safeBackdropPoint();
  await movePointer(backdrop);
  await page.evaluate(()=>window.clipboardLine.command('hide'));
  await until(
   readPeekStatus,
   value=>!value.visible&&!value.stateVisible&&!value.peeking&&!value.peek.active
  );
  await fixtureCommand({action:'focus',target:'plain'});
  const focused=await until(fixtureState,value=>value.foreground===value.handle);
  return{backdrop,fixtureHandle:focused.handle};
 };

 try{
  const setupSettings=await page.evaluate(()=>window.clipboardLine.command('setSettings',{patch:{captureImages:true,openAfterScreenshot:true}}));
  assert.ok(!setupSettings.result?.error,setupSettings.result?.error);

  const firstRun=await prepareClosedWithFixture();
  const startedAt=Date.now();
  await capturePngFromClipboard('PEEK_1_'+(startedAt%100000),'#cde9ff');
  const duringPeek=await readPeekStatus();
  assert.equal(duringPeek.visible,true,JSON.stringify(duringPeek));
  assert.equal(duringPeek.focused,false,'Peeking shelf must open with showInactive without stealing window focus');
  assert.equal(duringPeek.peeking,true,JSON.stringify(duringPeek));
  assert.equal(duringPeek.peek.active,true,JSON.stringify(duringPeek));
  assert.equal(duringPeek.peek.held,false,JSON.stringify(duringPeek));
  assert.equal((await fixtureCommand({action:'report'})).foreground,firstRun.fixtureHandle,'Foreground application must keep Windows activation during peek');

  await until(
   readPeekStatus,
   value=>!value.visible&&!value.stateVisible&&!value.peeking&&!value.peek.active,
   10000
  );
  const elapsedMs=Date.now()-startedAt;
  assert.ok(elapsedMs>=1800,'Peek should remain open near the 2500 ms window before auto-retracting (elapsed '+elapsedMs+' ms)');
  assert.equal((await fixtureCommand({action:'report'})).foreground,firstRun.fixtureHandle,'Auto-retracting peek must preserve external foreground activation');
  check('background image capture peeks via showInactive without stealing foreground focus and auto-retracts after 2500 ms');

  const hoverRun=await prepareClosedWithFixture();
  const hoverItemId=await capturePngFromClipboard('PEEK_HOVER_'+Date.now()%100000,'#dff5d8');
  const cardCenter=await until(
   ()=>page.evaluate(id=>{
    const card=document.querySelector('[data-shelf="image"] [data-item-id="'+id+'"]');
    if(!card)return null;
    const rect=card.getBoundingClientRect();
    const x=rect.left+rect.width/2,y=rect.top+rect.height/2;
    const hit=document.elementFromPoint(x,y);
    return rect.width>10&&rect.height>10&&rect.top>=0&&rect.bottom<=innerHeight&&hit?.closest?.('[data-item-id]')===card?{x,y}:null;
   },hoverItemId),
   Boolean
  );
  await movePointer(cardCenter);
  await until(readPeekStatus,value=>value.peek.held===true);
  await new Promise(resolve=>setTimeout(resolve,2800));
  const heldAfterWindow=await readPeekStatus();
  assert.equal(heldAfterWindow.visible,true,'Hovering a peeking card must hold the shelf open past 2500 ms');
  assert.equal(heldAfterWindow.peeking,true);
  assert.equal(heldAfterWindow.peek.held,true);
  await movePointer(hoverRun.backdrop);
  await until(
   readPeekStatus,
   value=>!value.visible&&!value.stateVisible&&!value.peeking&&!value.peek.active,
   8000
  );
  assert.equal((await fixtureCommand({action:'report'})).foreground,hoverRun.fixtureHandle);
  check('hovering a peeking card holds auto-retraction past 2500 ms and leaving retracts cleanly');

  await prepareClosedWithFixture();
  const imageDragId=await capturePngFromClipboard('PEEK_IMG_DRAG_'+Date.now()%100000,'#fde6c4');
  const startDragCalls=await application.evaluate(()=>{
   const contents=global.__clipboardLineTest.getWindow().webContents;
   global.__peekDragCalls=[];
   global.__peekOriginalStartDrag=contents.startDrag;
   contents.startDrag=payload=>{
    global.__peekDragCalls.push({
     files:[...(payload?.files||[])],
     iconReady:Boolean(payload?.icon&&!payload.icon.isEmpty())
    });
   };
   return true;
  });
  assert.equal(startDragCalls,true);
  restoredStartDrag=true;
  await page.evaluate(id=>{
   const card=document.querySelector('[data-shelf="image"] [data-item-id="'+id+'"]');
   if(!card)throw new Error('Peeking image card missing before dragstart');
   const dataTransfer=new DataTransfer();
   card.dispatchEvent(new DragEvent('dragstart',{bubbles:true,cancelable:true,dataTransfer}));
  },imageDragId);
  const imageDragState=await until(
   ()=>application.evaluate(()=>({
    calls:[...(global.__clipboardLineTest?global.__peekDragCalls:[])],
    visible:global.__clipboardLineTest.getWindow().isVisible(),
    peeking:global.__clipboardLineTest.state().peeking,
    peek:global.__clipboardLineTest.getPeekState()
   })),
   value=>value.calls.length===1&&!value.peeking&&!value.peek.active
  );
  assert.equal(imageDragState.calls[0].iconReady,true);
  const expectedMediaPath=await application.evaluate((_electron,id)=>global.__clipboardLineTest.store.mediaPath(id),imageDragId);
  assert.ok(imageDragState.calls[0].files.includes(expectedMediaPath),JSON.stringify({expectedMediaPath,calls:imageDragState.calls}));
  await new Promise(resolve=>setTimeout(resolve,2800));
  const afterImageDragDelay=await application.evaluate(()=>{
   const h=global.__clipboardLineTest;
   return{visible:h.getWindow().isVisible(),stateVisible:h.state().windowVisible,peeking:h.state().peeking,peek:h.getPeekState()};
  });
  assert.equal(afterImageDragDelay.visible,true,'Dragging an image out of a peeking shelf promotes peek and keeps shelf open past 2500 ms');
  assert.equal(afterImageDragDelay.stateVisible,true);
  assert.equal(afterImageDragDelay.peeking,false);
  assert.equal(afterImageDragDelay.peek.active,false);
  await application.evaluate(()=>{
   const contents=global.__clipboardLineTest.getWindow().webContents;
   if(global.__peekOriginalStartDrag)contents.startDrag=global.__peekOriginalStartDrag;
   delete global.__peekOriginalStartDrag;
   delete global.__peekDragCalls;
  });
  restoredStartDrag=null;

  await prepareClosedWithFixture();
  await capturePngFromClipboard('PEEK_TXT_DRAG_'+Date.now()%100000,'#f3d5ff');
  await application.evaluate(()=>{
   const win=global.__clipboardLineTest.getWindow();
   global.__peekIgnoreMouseEvents=[];
   global.__peekOriginalIgnoreMouse=win.setIgnoreMouseEvents;
   win.setIgnoreMouseEvents=(ignore,options)=>{
    global.__peekIgnoreMouseEvents.push(ignore);
    return global.__peekOriginalIgnoreMouse.call(win,ignore,options);
   };
  });
  restoredIgnoreMouseEvents=true;
  const textCardFound=await page.evaluate(()=>{
   const card=document.querySelector('[data-shelf="text"] .card');
   if(!card)return null;
   card.dispatchEvent(new DragEvent('dragstart',{bubbles:true,cancelable:true,dataTransfer:new DataTransfer()}));
   return card.dataset.itemId;
  });
  assert.ok(textCardFound,'Text card must be available to verify non-image drag promotion from peek');
  await until(
   ()=>application.evaluate(()=>({
    events:[...(global.__peekIgnoreMouseEvents||[])],
    peeking:global.__clipboardLineTest.state().peeking,
    peek:global.__clipboardLineTest.getPeekState()
   })),
   value=>value.events.includes(true)&&!value.peeking&&!value.peek.active
  );
  await new Promise(resolve=>setTimeout(resolve,2800));
  const duringTextDrag=await application.evaluate(()=>{
   const h=global.__clipboardLineTest;
   return{visible:h.getWindow().isVisible(),stateVisible:h.state().windowVisible,peeking:h.state().peeking,peek:h.getPeekState()};
  });
  assert.equal(duringTextDrag.visible,true,'Dragging a text card from a peeking shelf keeps shelf open past 2500 ms');
  assert.equal(duringTextDrag.peeking,false);
  await page.evaluate(id=>{
   const card=document.querySelector('[data-shelf="text"] [data-item-id="'+id+'"]');
   if(!card)throw new Error('Dragged text card missing before dragend');
   card.dispatchEvent(new DragEvent('dragend',{bubbles:true,cancelable:true,dataTransfer:new DataTransfer()}));
  },textCardFound);
  await until(
   ()=>application.evaluate(()=>{
    const events=global.__peekIgnoreMouseEvents||[];
    return{last:events[events.length-1],visible:global.__clipboardLineTest.getWindow().isVisible()};
   }),
   value=>value.last===false&&value.visible===true
  );
  await application.evaluate(()=>{
   const win=global.__clipboardLineTest.getWindow();
   if(global.__peekOriginalIgnoreMouse)win.setIgnoreMouseEvents=global.__peekOriginalIgnoreMouse;
   delete global.__peekOriginalIgnoreMouse;
   delete global.__peekIgnoreMouseEvents;
  });
  restoredIgnoreMouseEvents=null;
  check('dragging a card out from a peeking shelf promotes peek, invokes native drag or overlay, and keeps shelf open');

  const offSettings=await page.evaluate(()=>window.clipboardLine.command('setSettings',{patch:{openAfterScreenshot:false}}));
  assert.ok(!offSettings.result?.error,offSettings.result?.error);
  const quietRun=await prepareClosedWithFixture();
  await capturePngFromClipboard('PEEK_OFF_'+Date.now()%100000,'#ffd6dc',{expectReveal:false});
  await new Promise(resolve=>setTimeout(resolve,350));
  const whileDisabled=await application.evaluate(()=>{
   const h=global.__clipboardLineTest,win=h.getWindow(),st=h.state(),ps=h.getPeekState();
   return{visible:win.isVisible(),stateVisible:st.windowVisible,peeking:st.peeking,peek:ps};
  });
  assert.equal(whileDisabled.visible,false,'Disabling openAfterScreenshot captures images without peeking');
  assert.equal(whileDisabled.stateVisible,false);
  assert.equal(whileDisabled.peeking,false);
  assert.equal(whileDisabled.peek.active,false);
  assert.equal((await fixtureCommand({action:'report'})).foreground,quietRun.fixtureHandle);
  check('disabling openAfterScreenshot captures images silently without peeking');
 }finally{
  if(restoredStartDrag){
   await application.evaluate(()=>{
    const contents=global.__clipboardLineTest?.getWindow?.()?.webContents;
    if(contents&&global.__peekOriginalStartDrag)contents.startDrag=global.__peekOriginalStartDrag;
    delete global.__peekOriginalStartDrag;
    delete global.__peekDragCalls;
   }).catch(()=>{});
  }
  if(restoredIgnoreMouseEvents){
   await application.evaluate(()=>{
    const win=global.__clipboardLineTest?.getWindow?.();
    if(win&&global.__peekOriginalIgnoreMouse)win.setIgnoreMouseEvents=global.__peekOriginalIgnoreMouse;
    delete global.__peekOriginalIgnoreMouse;
    delete global.__peekIgnoreMouseEvents;
   }).catch(()=>{});
  }
  await page.evaluate(ids=>{
   if(!ids.length)return;
   return window.clipboardLine.command('trash',{ids}).then(()=>window.clipboardLine.command('delete',{ids}));
  },createdIds).catch(()=>{});
  await page.evaluate(patch=>window.clipboardLine.command('setSettings',{patch}),previousSettings).catch(()=>{});
  await page.evaluate(()=>window.clipboardLine.command('hide')).catch(()=>{});
  await fixtureCommand({action:'focus',target:'plain'}).catch(()=>{});
  await page.mouse.move(0,0).catch(()=>{});
 }
};
