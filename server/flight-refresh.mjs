// A Vite document reload discards both WebGL contexts and the current
// approach. For source edits, refresh only idle tabs. A newly connected tab
// already loads fresh files and must not receive a queued reload either.
export function flightRefresh(){
 const inAir=new WeakSet()
 return {
  name:'3dair-flight-refresh',apply:'serve',
  configureServer(server){
   server.ws.on('3dair:flight',(active,client)=>{
    if(active===true)inAir.add(client)
    else inAir.delete(client)
   })
  },
  handleHotUpdate({server,file,modules,timestamp}){
   if(!modules.length||!file.startsWith(server.config.root+'/src/')||!/[.](js|json)$/.test(file))return
   const clients=[...server.ws.clients]
   if(clients.length&&!clients.some(tab=>inAir.has(tab)))return
   const invalidated=new Set()
   for(const mod of modules)server.moduleGraph.invalidateModule(mod,invalidated,timestamp,true)
   for(const tab of clients){
    if(inAir.has(tab))tab.send('3dair:source-updated')
    else tab.send({type:'full-reload',path:'*'})
   }
   return []
  }
 }
}
