import {defineConfig, loadEnv} from 'vite'
import {existsSync,readdirSync} from 'node:fs'
import {viteStaticCopy} from 'vite-plugin-static-copy'
import {trafficPlugin} from './server/traffic.mjs'
import {flightRefresh} from './server/flight-refresh.mjs'
function installedModels(){
 return ['models','fleet/a'].flatMap(dir=>{
  const folder='public/'+dir
  return existsSync(folder)?readdirSync(folder).filter(name=>/^[\w-]+\.gl(b|tf)$/.test(name)).map(name=>dir+'/'+name):[]
 })
}
export default defineConfig(({mode})=>({
 define:{'import.meta.env.AIRCRAFT_FILES':JSON.stringify(installedModels())},
 plugins:[flightRefresh(),trafficPlugin(loadEnv(mode,process.cwd(),['CESIUM_ION_TOKEN','ADSB_LOL_KEY','ADSB_LOL_PLAN','MODEL_REQUESTS_DB'])),viteStaticCopy({targets:['Cesium.js','Assets','Widgets','Workers','ThirdParty'].map(name=>({src:'node_modules/cesium/Build/Cesium/'+name,dest:'cesium',rename:{stripBase:4}}))})],
 server:{fs:{deny:['.env','.env.*','**/.git/**','**/.local/**','**/assets/**','**/*.blend*','**/*.fbx','**/*.obj','**/.dev.vars*','**/*.gguf','**/*.pem','**/*.key']},watch:{ignored:['**/.local/**','**/assets/**']}},
 build:{chunkSizeWarningLimit:3200,rolldownOptions:{input:{index:'index.html',fleet:'fleet.html',requests:'requests.html',evaluation:'evaluation.html',license:'license.html'}}}
}))
