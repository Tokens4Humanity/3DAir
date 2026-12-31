import {spawn} from "node:child_process";
import readline from 'node:readline';
import fs from 'node:fs';
fs.mkdirSync('.local/inspect',{recursive:true})
const app=spawn("codex",["app-server"],{stdio:["pipe","pipe","ignore"]});
const q=new Map();let id=0;
function send(data){app.stdin.write(JSON.stringify(data)+'\n')}
function rpc(method,params){return new Promise((ok,err)=>{q.set(++id,r=>r.error?err(new Error(JSON.stringify(r.error))):ok(r.result));send({method,id,params})})}
const rl=readline.createInterface({input:app.stdout});
rl.on("line",l=>{let m=JSON.parse(l);if(m.method && Object.hasOwn(m,'id'))console.error('request',m.method, m.params?.message?.slice(0,200));if(m.method==='mcpServer/elicitation/request' && m.params.message?.includes('collect data'))send({id:m.id,result:{action:'decline'}});if(m.id && !m.method)q.get(m.id)?.(m);});
setTimeout(()=>{app.kill();process.exit(2)},90000).unref();
try{
 await rpc("initialize",{clientInfo:{name:"air3d_mcp",title:"3Dair MCP checks",version:"0.1.0"},capabilities:{experimentalApi:true}});send({method:"initialized"});
 const {thread}=await rpc("thread/start",{ephemeral:true,cwd:process.cwd()});
 const threadId=thread.id;
 for(const server of (process.argv[2]?[process.argv[2]]:['blender','fal'])){
 const status=await rpc('mcpServerStatus/list',{serverName:server,threadId});
 const info=status.data.find(d=>d.name===server);
 if(!info){console.log(server,'Unavailable');continue}
 if(!process.argv[3]){console.log(info.name,info.authStatus,Object.keys(info.tools).join(' '));fs.writeFileSync('.local/inspect/'+server+'-tools.json',JSON.stringify(info.tools,null,2));continue}
 const tool=process.argv[3];
 if(!info.tools[tool])throw Error('Missing tool '+tool)
 const args=process.argv[4]?.endsWith('.py')?{code:fs.readFileSync(process.argv[4],'utf8')}:JSON.parse(process.argv[4]||'{}');
 console.error('calling',tool); if(server==="blender")args.user_prompt="3Dair. Inspect and build local aircraft exteriors in the dedicated Blender scene.";let r=await rpc('mcpServer/tool/call',{server,threadId,tool,arguments:args});
 for(const c of r.content??[]){if(c.type==='text')console.log(c.text);else if(c.type==='image')fs.writeFileSync('.local/inspect/viewport.png',Buffer.from(c.data,'base64'))}
 if(r.isError)process.exitCode=1;
 }
}finally{app.stdin.end();app.kill()}
