import assert from 'node:assert/strict'
import test from 'node:test'
import {cleanLook,defaultLook} from '../build/shared/look.js'
import {imagine,speciesLook} from '../build/shared/runner-ideas.js'

const clara=defaultLook(0),eloise=defaultLook(1)

test('learned style associates new word forms with themes and respects explicit traits',()=>{
  // None of these three inflections are training examples.
  for(const [prompt,title] of [
    ['a skateboarding robot','Track star'],
    ['a team of mermaids','Deep sea'],
    ['a glittering bunny','Fairy dust']
  ]){
    const a=imagine(clara,prompt)
    assert.equal(a.style,title)
    assert.deepEqual(a,imagine(clara,prompt))
  }
  const cat=imagine(clara,'A space cat named Luna in a purple hoodie with headphones')
  assert.equal(cat.style,'Moon mission')
  assert.equal(cat.look.name,'Luna')
  assert.equal(cat.look.species,'cat')
  assert.equal(cat.look.hat,'headphones')
  assert.equal(cat.look.outfit,'hoodie')
  assert.equal(cat.look.color,'#9548e2')
  assert.deepEqual(cat.look,cleanLook(cat.look))
  assert.deepEqual(clara,defaultLook(0))
})

test('follow-up edits preserve everything except the requested traits',()=>{
  const built=imagine(eloise,'a garden princess with a tiara, long hair and round glasses').look
  const after=imagine(built,'now make her hair purple and remove her hat')
  assert.deepEqual(after.look,{...built,hairColor:'#9548e2',hat:'none'})
  assert.deepEqual(imagine(after.look,'just change her eye colour to blue').look,{...after.look,eyes:'#277cf4'})
  assert.deepEqual(imagine(after.look,'call her Zoë').look,{...after.look,name:'Zoë'})
  assert.deepEqual(imagine(built,'take off the glasses and hat').look,{...built,glasses:'none',hat:'none'})
  assert.deepEqual(imagine(clara,'keep her hair and give her a red bow').look,{...clara,hat:'bow',accent:'#e93547'})
  const tinted=imagine(clara,'make her outfit darker')
  assert.deepEqual(tinted.changed,['color'])
  assert.notEqual(tinted.look.color,clara.color)
})

test('multiple named colours, hair styles and custom hex swatches bind independently',()=>{
  const prompt='A girl with curly brown hair, green eyes, dark skin, a #23f dress and a #66ee88 bow'
  assert.deepEqual(imagine(clara,prompt).look,{
    ...clara,hair:'puffs',hairColor:'#705442',eyes:'#4db948',skin:'#965a3b',
    hat:'bow',accent:'#66ee88',outfit:'dress',color:'#2233ff'
  })
  assert.equal(imagine(clara,'give her longer hair').look.hair,'long')
  assert.equal(imagine(clara,'short straight hair').look.hair,'short')
  assert.equal(imagine(clara,'give her square glasses').look.glasses,'square')
  assert.equal(imagine(clara,'a blonde girl with pigtails').look.hairColor,'#f7c558')
})

test('colour and feature aliases also work in French and Spanish',()=>{
  const cat=imagine(clara,'un gato negro con ojos verdes').look
  assert.equal(cat.species,'cat')
  assert.equal(cat.skin,'#191527')
  assert.equal(cat.eyes,'#4db948')
  const child=imagine(clara,'une fille aux cheveux bruns et aux yeux bleus').look
  assert.equal(child.eyes,'#277cf4')
  assert.equal(child.hairColor,'#705442')
})

test('unrecognised edits and untrusted input never erase a valid look or emit extra properties',()=>{
  for(const text of ['','make him taller','    ','<script>','__proto__ constructor','name her 🤖']){
    assert.deepEqual(imagine(eloise,text).look,eloise)
  }
  const huge=imagine(eloise,'a bunny wearing '+'glasses '.repeat(10000))
  assert.equal(huge.look.species,'bunny')
  assert.deepEqual(cleanLook(huge.look),huge.look)
  assert.deepEqual(speciesLook(eloise,'human'),eloise)
  assert.equal(speciesLook(defaultLook(2),'human').hair,'bob')
})
