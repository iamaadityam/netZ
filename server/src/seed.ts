import { session } from './db.js';

const people = [
 {id:'p-aya',name:'Ayaan Mehta',role:'Student',year:'Final year',headline:'Computer Science · seeking ML project feedback',avatar:'AM',institution:'Northstar Institute of Technology',location:'Bengaluru',linkedin:'https://linkedin.com',skills:['Python','Machine Learning','React'],intent:'I want an ML internship and feedback on my computer vision project.',status:'seeking'},
 {id:'p-priya',name:'Priya Nair',role:'Alumna',year:'Class of 2021',headline:'ML Engineer at TerraVision',avatar:'PN',institution:'Northstar Institute of Technology',location:'Bengaluru',linkedin:'https://linkedin.com',skills:['Machine Learning','Computer Vision','Python'],offer:'Project reviews and career mentorship',availability:'2 sessions/month',status:'available'},
 {id:'p-rohan',name:'Rohan Shah',role:'Alumnus',year:'Class of 2019',headline:'Founder · building developer tools',avatar:'RS',institution:'Northstar Institute of Technology',location:'Mumbai',linkedin:'https://linkedin.com',skills:['Startups','Product Management','React'],offer:'Founder office hours and product feedback',availability:'Monthly',status:'available'},
 {id:'p-maya',name:'Maya Iyer',role:'Alumna',year:'Class of 2022',headline:'Software Engineer at Orbit',avatar:'MI',institution:'Northstar Institute of Technology',location:'Hyderabad',linkedin:'https://linkedin.com',skills:['React','TypeScript','Interviewing'],offer:'Mock interviews and internship advice',availability:'Weekly',status:'available'},
 {id:'p-dev',name:'Dev Kapoor',role:'Alumnus',year:'Class of 2020',headline:'Data Scientist at Helix Labs',avatar:'DK',institution:'Northstar Institute of Technology',location:'Pune',linkedin:'https://linkedin.com',skills:['Machine Learning','Python','Data Science'],offer:'ML mentorship',availability:'Currently full',status:'unavailable'},
 {id:'p-leena',name:'Leena Bose',role:'Faculty',year:'Faculty',headline:'Research lead · Vision Systems Lab',avatar:'LB',institution:'Northstar Institute of Technology',location:'Bengaluru',linkedin:'https://linkedin.com',skills:['Computer Vision','Research','Machine Learning'],offer:'Research guidance for vision projects',availability:'1 student/semester',status:'available'}
];

export async function seed() {
 const s=session();
 const personRows=people.map(({offer,availability,intent,status,...person})=>person);
 const offerRows=people.filter(p=>p.offer).map(p=>({id:p.id,skills:p.skills,offer:p.offer,availability:p.availability,status:p.status}));
 try {
  await s.run(`CREATE CONSTRAINT person_id IF NOT EXISTS FOR (n:Person) REQUIRE n.id IS UNIQUE`);
  await s.run(`CREATE CONSTRAINT institution_id IF NOT EXISTS FOR (n:Institution) REQUIRE n.id IS UNIQUE`);
  await s.run(`CREATE CONSTRAINT skill_name IF NOT EXISTS FOR (n:Skill) REQUIRE n.name IS UNIQUE`);
  await s.run(`CREATE CONSTRAINT intent_id IF NOT EXISTS FOR (n:Intent) REQUIRE n.id IS UNIQUE`);
  await s.run(`CREATE CONSTRAINT offer_id IF NOT EXISTS FOR (n:Offer) REQUIRE n.id IS UNIQUE`);
  await s.run(`CREATE CONSTRAINT intro_id IF NOT EXISTS FOR (n:Introduction) REQUIRE n.id IS UNIQUE`);
  await s.run(`MERGE (i:Institution {id:'northstar',name:'Northstar Institute of Technology',synthetic:true})`);
  await s.run(`UNWIND $people AS p
    MERGE (person:Person {id:p.id}) SET person += p{.name,.role,.year,.headline,.avatar,.institution,.location,.linkedin}, person.synthetic=true
    WITH person,p MATCH (i:Institution {id:'northstar'})
    MERGE (person)-[:MEMBER_OF]->(i)
    WITH person,p UNWIND p.skills AS skillName
    MERGE (skill:Skill {name:skillName}) MERGE (person)-[:HAS_SKILL]->(skill)`,{people:personRows});
  await s.run(`MATCH (p:Person {id:'p-aya'}) MERGE (i:Intent {id:'intent-aya'}) SET i.text=p.intent,i.helpType='project review',i.createdAt=datetime() MERGE (p)-[:HAS_INTENT]->(i)`);
  await s.run(`UNWIND $people AS p
    MATCH (person:Person {id:p.id}) MERGE (o:Offer {id:'offer-'+p.id})
    SET o.description=p.offer,o.availability=p.availability,o.status=p.status,o.synthetic=true
    MERGE (person)-[:CAN_OFFER]->(o)
    WITH person,o,p UNWIND p.skills AS skillName MATCH (skill:Skill {name:skillName}) MERGE (o)-[:ABOUT]->(skill)`,{people:offerRows});
  await s.run(`MATCH (a:Person {id:'p-priya'}),(b:Person {id:'p-aya'}) MERGE (a)-[:CONNECTED_TO {kind:'alumni network'}]->(b)`);
 } finally { await s.close(); }
}

export { people };
