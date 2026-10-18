import express from 'express';
import cors from 'cors';
import { randomUUID } from 'node:crypto';
import { driver, session, asNumber } from './db.js';
import { seed } from './seed.js';

const app=express();
app.use(cors({origin:process.env.CLIENT_ORIGIN ?? 'http://localhost:5173'}));
app.use(express.json({limit:'32kb'}));
const port=Number(process.env.PORT ?? 4000);
app.get('/api/health',async(_req,res)=>{try{const s=session();await s.run('RETURN 1');await s.close();res.json({ok:true,database:'neo4j'});}catch{res.status(503).json({ok:false,error:'Neo4j is not reachable'});}});
app.get('/api/people',async(_req,res)=>{const s=session();try{const r=await s.run(`MATCH (p:Person) OPTIONAL MATCH (p)-[:HAS_SKILL]->(sk:Skill) WITH p,collect(DISTINCT sk.name) AS skills OPTIONAL MATCH (p)-[:CAN_OFFER]->(o:Offer) RETURN p,skills,o ORDER BY p.name`);res.json(r.records.map(x=>({...x.get('p').properties,skills:x.get('skills'),offer:x.get('o')?.properties??null})));}catch(e){res.status(500).json({error:'Could not load people'});}finally{await s.close();}});
app.post('/api/match',async(req,res)=>{
 const text=typeof req.body?.text==='string'?req.body.text.trim().slice(0,500):'';
 const skillInput=Array.isArray(req.body?.skills)?req.body.skills.filter((x:unknown)=>typeof x==='string').slice(0,8):[];
 if(!text&&!skillInput.length)return res.status(400).json({error:'Describe what help you need or choose a skill.'});
 const words=(text+' '+skillInput.join(' ')).toLowerCase();
 const s=session();try{
  await s.run(`MATCH (requester:Person {id:'p-aya'}) MERGE (i:Intent {id:'intent-aya'}) SET i.text=$text,i.updatedAt=datetime() MERGE (requester)-[:HAS_INTENT]->(i)`,{text:text||skillInput.join(', ')});
  const r=await s.run(`MATCH (p:Person)-[:CAN_OFFER]->(o:Offer)
   OPTIONAL MATCH (p)-[:HAS_SKILL]->(ps:Skill)
   OPTIONAL MATCH (o)-[:ABOUT]->(os:Skill)
   WITH p,o,collect(DISTINCT ps.name) AS skills,collect(DISTINCT os.name) AS offerSkills
   OPTIONAL MATCH (p)-[:MEMBER_OF]->(inst:Institution)<-[:MEMBER_OF]-(requester:Person {id:'p-aya'})
   WITH p,o,skills,offerSkills,inst,CASE WHEN inst IS NULL THEN false ELSE true END AS sharedInstitution
   WITH p,o,skills,offerSkills,sharedInstitution,
    [x IN skills WHERE any(term IN $terms WHERE toLower(x) CONTAINS term)] AS hits,
    [x IN offerSkills WHERE any(term IN $terms WHERE toLower(x) CONTAINS term)] AS offerHits,
    any(term IN $terms WHERE toLower(o.description) CONTAINS term) AS offerTextHit
   WITH p,o,skills,sharedInstitution,hits,offerHits,offerTextHit,
    (size(hits)*3 + size(offerHits)*2 + CASE WHEN sharedInstitution THEN 2 ELSE 0 END + CASE WHEN o.status='available' THEN 2 WHEN o.status='unavailable' THEN -5 ELSE 0 END) AS score
   WHERE size(hits)+size(offerHits)>0 OR offerTextHit
   RETURN p, o, skills, hits, offerHits, offerTextHit, sharedInstitution, score ORDER BY score DESC, p.name`,{terms:words.split(/[^a-z0-9+#.]+/).filter((x:string)=>x.length>2)});
  const matches=r.records.map(x=>{const p=x.get('p').properties,o=x.get('o').properties,hits=x.get('hits') as string[],offerHits=x.get('offerHits') as string[],offerTextHit=x.get('offerTextHit'),shared=x.get('sharedInstitution');const reasons:string[]=[];if(hits.length)reasons.push(`Expertise in ${hits.slice(0,2).join(' and ')}`);if(offerHits.length||offerTextHit)reasons.push(`Offers ${o.description}`);if(shared)reasons.push('Part of your institution network');if(o.status==='available')reasons.push(`Availability: ${o.availability}`);return{...p,skills:x.get('skills'),offer:o,score:asNumber(x.get('score')),reasons};});
  res.json({matches,parsed:{text,skills:[...new Set([...skillInput,...matches.flatMap(m=>m.skills)])].filter((x:string)=>words.includes(x.toLowerCase())).slice(0,8)}});
 }catch(e){console.error(e);res.status(500).json({error:'Matching is temporarily unavailable'});}finally{await s.close();}
});
app.post('/api/introductions',async(req,res)=>{const {fromId,toId,message}=req.body??{};if(typeof fromId!=='string'||typeof toId!=='string'||typeof message!=='string'||message.trim().length<8||message.length>600)return res.status(400).json({error:'Provide a person, recipient and message (8–600 characters).'});const s=session();const id=randomUUID();try{const r=await s.run(`MATCH (a:Person {id:$fromId}),(b:Person {id:$toId}) CREATE (i:Introduction {id:$id,message:$message,status:'pending',createdAt:datetime()}) CREATE (a)-[:REQUESTED]->(i)-[:TO_PERSON]->(b) RETURN i`,{fromId,toId,message:message.trim(),id});if(!r.records.length)return res.status(404).json({error:'Person not found'});res.status(201).json(r.records[0].get('i').properties);}catch{res.status(500).json({error:'Could not send request'});}finally{await s.close();}});
app.get('/api/introductions',async(_req,res)=>{const s=session();try{const r=await s.run(`MATCH (a:Person)-[:REQUESTED]->(i:Introduction)-[:TO_PERSON]->(b:Person) RETURN i,a.name AS fromName,b.name AS toName ORDER BY i.createdAt DESC LIMIT 30`);res.json(r.records.map(x=>({...x.get('i').properties,fromName:x.get('fromName'),toName:x.get('toName')})));}catch{res.status(500).json({error:'Could not load requests'});}finally{await s.close();}});
app.patch('/api/introductions/:id',async(req,res)=>{const status=req.body?.status;if(!['accepted','declined','completed'].includes(status))return res.status(400).json({error:'Status must be accepted, declined or completed.'});const s=session();try{const r=await s.run(`MATCH (i:Introduction {id:$id}) SET i.status=$status,i.updatedAt=datetime() RETURN i`,{id:req.params.id,status});if(!r.records.length)return res.status(404).json({error:'Request not found'});res.json(r.records[0].get('i').properties);}catch{res.status(500).json({error:'Could not update request'});}finally{await s.close();}});
app.get('/api/graph',async(_req,res)=>{const s=session();try{const r=await s.run(`MATCH (p:Person)-[:HAS_SKILL]->(sk:Skill) RETURN p.id AS personId,p.name AS person,sk.name AS skill LIMIT 40`);res.json(r.records.map(x=>({personId:x.get('personId'),person:x.get('person'),skill:x.get('skill')})));}catch{res.status(500).json({error:'Could not load network'});}finally{await s.close();}});
app.listen(port,async()=>{console.log(`API listening on http://localhost:${port}`);try{await seed();console.log('Demo graph is ready.');}catch(e){console.error('Neo4j is not ready yet; start Neo4j, then restart the API.',e);}});
process.on('SIGINT',async()=>{await driver.close();process.exit(0);});
