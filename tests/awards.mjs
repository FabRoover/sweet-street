import test from 'node:test'
import assert from 'node:assert/strict'
import {Highlights, raceAwards} from '../build/shared/awards.js'
import {Chase} from '../build/server/simulation.js'
import {DURATION} from '../build/shared/play.js'

const street={radius:225,nodes:[{x:-500,y:0},{x:500,y:0}],edges:[{a:0,b:1}]}
const run=()=>Object.assign(new Highlights(),{metres:310})
const honour=(...h)=>raceAwards(h,h.map(()=>({score:0})))

test('dash stealing and shielding reward the right players',()=>{
  const thief=run(),defender=run()
  defender.note({what:'block',who:1,target:0},14)
  thief.note({what:'dash',who:0},20)
  thief.note({what:'steal',who:0,target:1},20.2)
  const awards=honour(thief,defender)
  assert.deepEqual(awards.map(a=>a.title),['The Tiara Bandit','Knight of the Round Vegetable'])
  assert.equal(thief.dashGrabs,1)
})

test('an early dash combo survives the effects buffer, and repeated final frames',()=>{
  const game=new Chase(street,()=>.5)
  game.time=0
  for(const p of game.pieces)p.rest=200
  const {x,y,a,b}=game.girls[0]
  for(const p of game.pieces.slice(0,2))Object.assign(p,{x,y,a,b,rest:0})
  game.input(0,{type:'dash'})
  game.step(.025)
  for(let i=0;i<30;i++)game.notice(1,'hit')
  assert.ok(!game.events.some(e=>e.what==='smash'))
  assert.equal(game.frame().awards,undefined)
  game.time=DURATION-.025
  game.step(.025)
  const end=game.frame()
  assert.equal(end.awards[0].title,'The Double Bonk Biscuit')
  assert.match(end.awards[0].reason,/2 sweets in a single dash/)
  assert.deepEqual(end.players[0].queue,[])
  assert.deepEqual(game.frame().awards,end.awards)
  assert.equal(new Chase(street,()=>.5).frame().awards,undefined)
})

test('different highlights earn different titles, even with equal scores',()=>{
  const dash=run(), late=run(), shield=run(), vacuum=run()
  dash.note({what:'dash'},10)
  dash.note({what:'grab'},11)
  late.note({what:'grab'},DURATION-2)
  shield.note({what:'save'},32)
  for(let i=0;i<4;i++)vacuum.note({what:'fruit',snack:'apple'},i)
  const awards=honour(dash,late,shield,vacuum)
  assert.deepEqual(awards.map(a=>a.title),['The Supersonic Hat Rack','The Last-Second Llama','The Broccoli Bodyguard','The Snackuum Cleaner'])
  assert.match(awards[3].reason,/4 snacks/)
})

test('competing for the same award gives the bigger feat the title',()=>{
  const first=run(),second=run()
  for(const h of [first,second])h.note({what:'save'},10)
  first.note({what:'fruit'},40)
  second.note({what:'save'},48)
  const awards=honour(first,second)
  assert.equal(awards[0].title,'The Fruit Bat in Trainers')
  assert.equal(awards[1].title,'The Broccoli Bodyguard')
  assert.match(awards[1].reason,/2 sweets/)
})

test('quiet matches, identical styles and idle seats all get unique titles',()=>{
  for(const n of [2,3,4])for(const moving of [true,false]){
    const stats=Array.from({length:n},()=>moving?run():new Highlights())
    const awards=honour(...stats)
    assert.equal(awards.length,n)
    assert.equal(new Set(awards.map(a=>a.title)).size,n)
    assert.ok(awards.every(a=>a.title&&a.reason))
    assert.deepEqual(awards,honour(...stats))
  }
})
