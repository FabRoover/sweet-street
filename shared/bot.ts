import type { Chase } from '../server/simulation.js'
import { dashDuration,DURATION,type Seat } from './play.js'
import { distance, sameRoad, type Track } from './roads.js'

/** One computer runner. The only way it affects the match is through Chase.input. */
export class Bot {
  private delay: number
  private lastTurn = -10
  private marker?: Track
  private triedPass = false

  constructor(private chase: Chase, private seat: Seat, private rand = Math.random) {
    // A human who steers during the countdown gets the first shot at the crown.
    this.delay = .29 + rand() * .28
  }

  // Use only visible objects. A full parade wants the nearest pool, a
  // shorter one will take a detour for a golden duck or a vegetable.
  private duckRun(ducks:NonNullable<Chase['ducks']>,go:(p:Track)=>void){
    const game=this.chase,me=game.girls[this.seat],line=ducks.lines[this.seat]
    const leading=game.girls.every(p=>p===me||me.score>p.score+4)
    this.delay=.48+this.rand()*.43+(leading?.36:0)
    const {roads,speed}=game,{nodes}=roads
    const field=roads.distances(me)
    const gap=(p:Track)=>sameRoad(me,p)?distance(me,p):
      Math.min(distance(nodes[p.a],p)+field[p.a],distance(nodes[p.b],p)+field[p.b])
    const available=!me.cooldown&&!me.burst
    const costToBank=(p:Track)=>gap(p)-(DURATION-game.time>8&&ducks.bonus(this.seat,p)?speed*1.9:0)
    const pool=ducks.pools.reduce((a,b)=>costToBank(a)<costToBank(b)?a:b)
    // A leader gets greedy and carries a longer, stealable parade.
    const banking=!!line.length&&(line.length>=(leading?7:4)||!leading&&line.some(b=>b.gold)||gap(pool)<21||
      DURATION-game.time<Math.max(8,gap(pool)/speed+3))
    if(available&&!banking&&game.time>2&&this.rand()<(leading?.14:.54)){
      for(const [i,tail] of ducks.lines.entries()){
        if(i===this.seat||game.girls[i].guard)continue
        const intercept=tail.find(b=>gap(b)<speed*1.45)
        if(intercept){
          go(intercept)
          game.input(this.seat,{type:'dash'})
          return
        }
      }
    }
    let target:Track=pool,cost=line.length?gap(pool)*(banking?.33:leading?2:1.19):Infinity
    if(!banking)for(const bird of ducks.loose){
      const value=gap(bird)*(bird.gold&&!leading?.65:1)
      if(value<cost){cost=value;target=bird}
    }
    const trip=game.journey
    if(!banking&&trip&&gap(trip.target)<speed*(trip.ends-game.time)){
      const value=gap(trip.target)*(trip.kind==='landmark'?.43:.33)
      if(value<cost){target=trip.target;cost=value}
    }
    const sweet=game.pieces.some(p=>!p.rest&&(p.kind==='candy'||p.kind==='choco')&&gap(p)<speed*1.13)
    if(!me.guard&&line.length&&DURATION-game.time>4){
      for(const veg of game.pieces){
        if(veg.rest||veg.kind!=='broccoli'&&veg.kind!=='carrot')continue
        const value=gap(veg)
        if(value<Math.min(sweet?30:17,cost)){target=veg;cost=value}
      }
    }
    go(target)
    if(available&&this.rand()<(sweet&&!me.guard?(leading?.3:.68):banking?.28:.08)){
      game.input(this.seat,{type:'dash'})
    }
  }

  update(dt: number) {
    const game = this.chase
    if (game.time < 0 || game.done) return
    const me = game.girls[this.seat]
    // A substitute in a multiplayer race can meet any of the other runners.
    const rivalCrowned=!game.team&&!game.landing&&game.holder>=0&&game.holder!==this.seat
    const rival=game.girls[rivalCrowned?game.holder:(this.seat+1)%game.girls.length]
    if(game.landing!==this.marker){
      this.marker=game.landing
      this.delay=Math.min(this.delay,.32)
    }
    this.delay -= dt
    // A partner's Dash is a brief invitation. Prioritise that boss even
    // when another one is closer and an ordinary turn would take too long.
    const assist=game.team&&!me.stun&&game.bosses.find(b=>
      b.assist&&b.assist.seat!==this.seat&&b.assist.until>=game.time+(me.burst?0:me.cooldown)&&
      game.time-b.hits[this.seat]>dashDuration&&game.roads.within(me,b,game.speed*2.45))
    if(assist)this.delay=Math.min(this.delay,.15)
    if (me.stun > 0 || this.delay > 0) return
    const coop=!!game.team
    const leading = me.score > rival.score + 3
    this.delay = .58 + this.rand() * .41 + (leading ? .67 : 0)
    const { roads, pieces, speed } = game
    const { nodes, exits } = roads
    const go=(p:Track)=>game.input(this.seat,{type:'go',x:p.x,y:p.y,
      ...(roads.hasBridges?{road:roads.index(p.a,p.b)}:{})})
    if(game.ducks)return this.duckRun(game.ducks,go)
    const running = game.holder === this.seat
    // Commit to the opening approach instead of reversing back to the
    // start as soon as the human grabs the crown. Respect a marker tap,
    // including the brief moment between landing and collection.
    if(!coop&&game.time<2&&me.moving&&!running)return
    if(me.waitAt&&sameRoad(me,me.waitAt)&&distance(me,me.waitAt)<.01)return
    // Use the same marked landing and compass as human runners. Decoys
    // appear only after the public marker's warning.
    const crown = !coop && (game.landing ?? (game.holder < 0 ? game.crown : undefined))
    // One chance per close encounter. Measure along streets so a runner on
    // the other side of a block or bridge won't draw the bot into a chase.
    const passing = rivalCrowned&&roads.within(me,rival,Math.min(28,speed*1.45))
    if (!passing) this.triedPass = false
    if (passing && !this.triedPass && game.time > 2 && !game.crownLock && !rival.guard && !me.cooldown) {
      this.triedPass = true
      if (this.rand() < (leading ? .22 : .65)) {
        const oldDirection = me.b
        go(rival)
        if (oldDirection !== me.b) this.lastTurn = game.time
        game.input(this.seat, { type:'dash' })
        return
      }
    }
    // A nearby visitor is tempting between crown races. The computer
    // gets the same two-hit opportunity, spending its normal Dash.
    if(game.mode==='chaos'&&!crown&&!passing&&!me.cooldown){
      const boss=game.bosses.find(b=>roads.within(me,b,speed*2))
      if(boss&&this.rand()<(leading?.25:.58)){
        go(boss)
        game.input(this.seat,{type:'dash'})
        return
      }
    }
    // Aim a second up the wearer's current street, never past their next
    // turn. We only use visible movement, never the human's queued input.
    // If the crown is locked or protected, take the chance to resupply.
    let intercept:Track|undefined
    if(rivalCrowned&&game.time>=2&&game.crownLock<.8&&rival.shield<1.4&&
        roads.within(me,rival,8*speed)&&this.rand()<(leading?.25:.73)){
      const ahead=nodes[rival.b],remaining=distance(rival,ahead)
      const lead=rival.moving&&!rival.stun?Math.min(.97,speed/(remaining||1)):0
      intercept={a:rival.a,b:rival.b,x:rival.x+(ahead.x-rival.x)*lead,y:rival.y+(ahead.y-rival.y)*lead}
      if(!leading)this.delay=Math.min(this.delay,.47)
    }
    const supplies = [...game.availablePowers,...pieces.filter(p=>!p.rest&&p.kind!=='choco'&&p.kind!=='candy')]
    const trip=game.journey
    const detour=trip&&(
      trip.kind==='infestation'&&trip.danger&&roads.within(me,trip.danger,37)||
      trip.kind==='zone'&&running||
      trip.kind==='escape'||
      trip.kind==='picnic'&&game.team!.lives<game.team!.max||
      trip.kind==='chest'&&!me.queue.length||
      trip.kind==='landmark'&&(!leading||coop)
    )&&roads.within(me,trip.target,speed*(trip.ends-game.time+1))?trip.target:undefined
    const target:Track = crown || intercept || detour || supplies.sort((a,b)=>distance(me,a)-distance(me,b))[0] || me
    const roaming = target===me
    if(me.queue.length&&!me.effects[me.queue[0]])game.input(this.seat,{type:'power'})
    if(coop){
      const help=(p:Track)=>{
        go(p)
        if(!me.cooldown&&roads.within(me,p,speed*2.45))game.input(this.seat,{type:'dash'})
        this.delay=.25
      }
      const jelly=game.team?.jelly
      if(jelly&&jelly.seat!==this.seat&&jelly.until>game.time+me.cooldown){
        help(game.girls[jelly.seat])
        return
      }
      if(assist){help(assist);return}
      if(!me.cooldown){
        const boss=game.bosses.find(p=>roads.within(me,p,speed*2.3))
        if(boss){help(boss);return}
        const save=pieces.find(p=>p.enemy&&!p.rest&&roads.within(me,p,speed*2)&&
          game.girls.some(q=>q!==me&&!q.immune&&!q.guard&&!q.burst&&roads.within(q,p,15)))
        if(save){help(save);return}
      }
      // Turn into a nearby sweet to rescue a teammate or help fill the shared heart.
      const threat=pieces.find(p=>p.enemy&&!p.rest&&roads.within(p,me,18))
      if(threat&&!me.cooldown&&this.rand()<.64){
        go(threat)
        game.input(this.seat,{type:'dash'})
        return
      }
    }
    const field = roads.distances(target)
    // Measure progress along streets, even when the target is just across
    // a narrow block. Direct distance alone makes a chaser circle the block.
    const gap = (p: Track) => sameRoad(p, target) ? distance(p, target) :
      Math.min(distance(p, nodes[p.a]) + field[p.a], distance(p, nodes[p.b]) + field[p.b])
    const start = gap(me)
    const pace = speed * (running ? .93 : 1.11) * (me.boost > 0 ? 1.43 : 1)
    const horizon = 1.65 * pace
    const nearby = [...pieces,...game.bosses].filter(p => p.rest <= 0 && distance(p, me) <= horizon + 13)
    // When ahead, take more chances and get distracted by snacks.
    const watchful = this.rand() > (leading ? .69 : .31)
    const playful = this.rand() < (leading ? .54 : .24)
    let best = -Infinity, aim: Track = target, danger = 0
    let branches = 0

    // Compare short walks through the next junction. Sample each branch at
    // roughly the collision radius so a sweet halfway along a road counts.
    function look(p: Track, travelled: number, progress: number, risk: number,
                  treat: number, reverse: boolean, depth: number) {
      const end = nodes[p.b], length = distance(p, end)
      const step = Math.min(length, horizon - travelled)
      const samples = Math.max(1, Math.ceil(step / 5))
      let q = p
      for (let i = 1; i <= samples; i++) {
        const span = step * i / samples, fraction = span / (length || 1)
        const eta = (travelled + span) / pace
        q = { a: p.a, b: p.b, x: p.x + (end.x - p.x) * fraction, y: p.y + (end.y - p.y) * fraction }
        progress = Math.max(progress, start - gap(q))
        for (const o of nearby) {
          const d = distance(o, q)
          if(roads.hasBridges&&d<12&&!roads.within(o,q,12))continue
          if (o.kind === 'choco' || o.kind === 'candy') {
            if (d < 12 && Math.max(me.shield,me.immune,me.burst) < eta) {
              risk = Math.max(risk, (1 - eta * .31) * Math.min(1, (12 - d) / 5))
            }
          } else if (d < 7) {
            const useful = o.kind === 'carrot' || o.kind === 'broccoli' ? me.shield < 1.5 : me.boost < 1.5
            if (useful) treat = Math.max(treat, 1 - eta * .33)
          }
        }
      }
      const deadEnd = exits[p.b].length === 1
      if (step === length && !deadEnd && travelled + step < horizon && depth < 6 && branches < 28) {
        branches++
        for (const { to } of exits[p.b]) {
          if (to !== p.a) look({ ...end, a: p.b, b: to }, travelled + step, progress, risk, treat, reverse, depth + 1)
        }
        return
      }
      const gain = gap(q) - start
      const escape = gain - Math.max(0, progress) - (deadEnd && length < horizon * 1.4 ? 12 : 0)
      const pursue = .68 * progress - .32 * gain
      const merit = (roaming ? escape : pursue) + treat * speed * (playful ? 3.2 : 1.1)
        - (watchful ? risk * speed * (running||coop ? 2.15 : 1.25) : 0)
        - (reverse ? turnCost : 0) + jitter() * speed * (playful ? 3.8 : .36)
      if (merit > best) {
        best = merit
        danger = risk
        // Aim just inside the edge. Tapping exactly on a junction can select
        // another street with the same endpoint, which changes the next turn.
        aim = { ...q, x: q.x + (p.x - q.x) * .035, y: q.y + (p.y - q.y) * .035 }
      }
    }
    const jitter = this.rand
    const turnCost = me.moving ? (game.time - this.lastTurn < 1.25 ? 16 : 5) : 0
    for (const reverse of [false, true]) {
      const p = reverse ? { x: me.x, y: me.y, a: me.b, b: me.a } : me
      look(p, 0, -Infinity, 0, 0, reverse, 0)
    }
    // Head straight for the visible marker, including a dead-end landing.
    if (!roaming && (start < pace * .94 || game.landing && danger < .3)) aim = target
    const oldDirection = me.b
    go(aim)
    if (oldDirection !== me.b) this.lastTurn = game.time

    const escapeDash = danger > .3
    const grabDash = crown && start > 9 && start < 3 * speed
    if (!coop && game.time > 2 && me.cooldown <= 0 && (escapeDash || grabDash) &&
        this.rand() < (leading ? .06 : .17)) game.input(this.seat, { type: 'dash' })
  }
}
