export type SensorStatus='normal'|'attention'|'warning'|'critical'
export interface InternalSensor {id:string;name:string;group:string;type:string;unit:string;current:number;status:SensorStatus;x:number;y:number;history:{date:string;value:number}[]}

export function generate80Sensors():InternalSensor[]{
  const list:InternalSensor[]=[]
  const groups=[
    {name:'拱肋层',key:'RB',count:20,types:['应变','应力'],units:['με','MPa']},
    {name:'拱脚层',key:'FT',count:15,types:['位移','应变'],units:['mm','με']},
    {name:'拉杆层',key:'TR',count:15,types:['应力','应变'],units:['MPa','με']},
    {name:'腹拱层',key:'SA',count:15,types:['位移','裂缝'],units:['mm','mm']},
    {name:'桥面层',key:'DK',count:15,types:['振动','位移'],units:['Hz','mm']},
  ]
  const dates=['05-12','05-13','05-14','05-15','05-16']
  groups.forEach(g=>{for(let i=1;i<=g.count;i++){
    const id=`${g.key}-${String(i).padStart(2,'0')}`,typeIndex=i%g.types.length,type=g.types[typeIndex],unit=g.units[typeIndex]
    let x=400,y=200
    if(g.name==='拱肋层'){const ratio=(i-1)/(g.count-1);x=150+ratio*500;y=315-Math.sin(ratio*Math.PI)*140}
    else if(g.name==='拱脚层'){const left=i<=8,ratio=left?(i-1)/7:(i-9)/6;x=left?110+ratio*50:640+ratio*50;y=295+(i%3)*8}
    else if(g.name==='拉杆层'){const ratio=(i-1)/(g.count-1);x=130+ratio*540;y=265+(i%3)*5}
    else if(g.name==='腹拱层'){const left=i<=8,ratio=left?(i-1)/7:(i-9)/6;x=left?160+ratio*95:545+ratio*95;y=210+(i%3)*15}
    else {const ratio=(i-1)/(g.count-1);x=100+ratio*600;y=105}
    let base=0,amplitude=1
    if(type==='应变'){base=220+(i%5)*60;amplitude=40}else if(type==='应力'){base=5.2+(i%3)*1.8;amplitude=.8}else if(type==='位移'){base=.6+(i%4)*.5;amplitude=.2}else if(type==='裂缝'){base=.08+(i%3)*.06;amplitude=.03}else if(type==='振动'){base=11.5+(i%3)*2.5;amplitude=.5}
    let status:SensorStatus='normal';if(i===7&&g.key==='RB')status='warning';else if(i===3&&g.key==='SA')status='attention';else if(i===12&&g.key==='FT')status='attention';else if(i===4&&g.key==='TR')status='warning';else if(i===9&&g.key==='RB')status='critical'
    const history=dates.map((date,index)=>({date,value:+(base+Math.sin(index+i)*amplitude).toFixed(2)}))
    list.push({id,name:`${g.name}${type}测点${String(i).padStart(2,'0')}`,group:g.name,type,unit,current:history[4].value,status,x:Math.round(x),y:Math.round(y),history})
  }})
  return list
}

export const initialInternalSensors=generate80Sensors()
const statusLabel:Record<SensorStatus,string>={normal:'◎ 正常',attention:'△ 注意',warning:'△ 警告',critical:'ⓘ 严重'}
const trends=['╲╲＿','╲＿╱','╲＿╱','＿╱￣','╱￣╲','╱￣╲','￣╲＿','╲＿╱']
export const sensorRows=initialInternalSensors.map((sensor,index)=>[sensor.id,sensor.name,`▧ ${sensor.group}`,sensor.type,`${sensor.current} ${sensor.unit}`,trends[index%trends.length],statusLabel[sensor.status]])
