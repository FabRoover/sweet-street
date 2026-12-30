import type { Chase } from '../server/simulation.js'
import { dashDuration,type Seat } from './play.js'
import { distance, sameRoad, type Track } from './roads.js'
import { alongRoads } from './trips.js'
import { helperCount } from './survival.js'

// Only CPU seats volunteer automatically. A human can always beat them to
// a rescue, and disconnected substitutes join the same team when they spawn.
const teammates=new WeakMap<Chase,Set<Seat>>()

/** One computer runner. The only way it affects the match is through Chase.input. */
export class Bot {
  private delay: number
  private lastTurn = -10
  private marker?: Track
  private triedPass = false
  private alert?:{until:number}
  private meetAfter=0

  constructor(private chase: Chase, private seat: Seat, private rand = Math.random) {
    // A human who steers during the countdown gets the first shot at the crown.
    this.delay = .29 + rand() * .28
    if(chase.team){
      const seats=teammates.get(chase)??new Set<Seat>()
      seats.add(seat)
      teammates.set(chase,seats)
    }
  }

  // One route field compares every CPU, including one already mid-Dash.
  // A bot on the wrong side of a river or still recharging must not call dibs.
  private volunteer(target:Track,until:number,dash:boolean){
    const g=this.chase,remaining=until-g.time,pace=g.speed*1.11
    if(remaining<=0||distance(g.girls[this.seat],target)>8+pace*(dash?2.25:1)*remaining)return false
    let gap:ReturnType<typeof alongRoads>|undefined
    let best=Infinity,chosen:Seat|undefined
    for(const seat of teammates.get(g)!){
      const runner=g.girls[seat]
      if(runner===target||runner.stun)continue
      const length=sameRoad(target,runner)?distance(target,runner):(gap??=alongRoads(g.roads,target))(runner)
      const walk=Math.max(0,length-6)/pace
      // Spend the sprint near the end of the route, never while it is
      // still too far to reach the ally before the burst runs out.
      let eta=walk
      if(dash){
        const bursting=runner.burst>0&&walk<=runner.burst*2.25
        eta=bursting?walk/2.25:Math.max(runner.cooldown,walk/2.25,walk-1.25*dashDuration)
      }
      if(eta<best||eta===best&&chosen!==undefined&&seat<chosen){chosen=seat;best=eta}
    }
    return chosen===this.seat&&best<remaining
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
    // React promptly to a new signal. Only do route work on a decision,
    // not at 40 Hz for the entire duration of the invitation.
    const team=game.team,jelly=team?.jelly
    const assist=team&&game.bosses.find(b=>b.assist&&b.assist.seat!==this.seat&&
      b.assist.until>game.time+(me.burst?0:me.cooldown)&&game.time-b.hits[this.seat]>dashDuration)
    const alert=jelly??assist?.assist
    if(alert!==this.alert){
      this.alert=alert
      if(alert)this.delay=Math.min(this.delay,.12)
    }
    if (me.stun > 0 || this.delay > 0) return
    const coop=!!team
    // A lead over just the next seat is not a lead over the field.
    const leading = !coop&&game.girls.every(p=>p===me||me.score>p.score+3)
    this.delay = .58 + this.rand() * .41 + (leading ? .67 : 0)
    const { roads, pieces, speed } = game
    const { nodes, exits } = roads
    const go=(p:Track)=>game.input(this.seat,{type:'go',x:p.x,y:p.y,
      ...(roads.hasBridges?{road:roads.index(p.a,p.b)}:{})})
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
    const snacks=pieces.filter(p=>!p.rest&&p.kind!=='choco'&&p.kind!=='candy')
    const waiting=team&&team.lives<team.max&&team.snacks>=team.goal-2&&helperCount(team)<2
    // Human seats need not be consecutive after a player leaves. Keep a
    // reachable snack for each person still needed to finish this heart.
    const missing=waiting?(team.solo!==undefined?[team.solo]:team.people??[])
      .filter(i=>!team.helpers?.includes(i)).map(i=>game.girls[i]):[]
    const reserved:typeof snacks=[]
    for(const person of missing){
      if(!snacks.length)break
      const gap=alongRoads(roads,person)
      const nearest=snacks.reduce((best,p)=>gap(p)<gap(best)?p:best)
      reserved.push(nearest)
      snacks.splice(snacks.indexOf(nearest),1)
    }
    const supplies=[...game.availablePowers,...snacks]
    const trip=game.journey
    const detour=trip&&(
      trip.kind==='infestation'&&trip.danger&&roads.within(me,trip.danger,37)||
      trip.kind==='zone'&&running||
      trip.kind==='escape'||
      trip.kind==='picnic'&&!reserved.length&&game.team!.lives<game.team!.max||
      trip.kind==='chest'&&!me.queue.length
    )&&roads.within(me,trip.target,speed*(trip.ends-game.time+1))?trip.target:undefined
    // Spread out in survival. Prefer an equally useful snack that a closer
    // teammate isn't already in position to collect. Rescues still come first.
    const supplyCost=(p:Track)=>{
      const d=distance(me,p)
      const covered=coop&&game.girls.some(g=>g!==me&&!g.stun&&distance(g,p)+2<d)
      return d+(covered?speed:0)
    }
    const target:Track = crown || intercept || detour || supplies.sort((a,b)=>supplyCost(a)-supplyCost(b))[0] || me
    const roaming = target===me
    const saveSnack=me.queue[0]==='vacuum'&&reserved.some(p=>roads.within(me,p,52))
    if(me.queue.length&&!saveSnack&&!me.effects[me.queue[0]])game.input(this.seat,{type:'power'})
    if(coop){
      const help=(p:Track,range=2.45)=>{
        go(p)
        if(!me.cooldown&&roads.within(me,p,speed*range))game.input(this.seat,{type:'dash'})
        this.delay=.25
      }
      if(jelly&&jelly.seat!==this.seat&&this.volunteer(game.girls[jelly.seat],jelly.until,true)){
        help(game.girls[jelly.seat],3.65)
        return
      }
      if(assist&&roads.within(me,assist,8+speed*2.45*(assist.assist!.until-game.time))){
        help(assist,3.7)
        return
      }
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
      // A moving partner can close a nearly full meter by crossing paths.
      // Don't escort an idle player, spend Dash, or keep circling after contact.
      if(waiting&&game.time>=this.meetAfter&&!jelly){
        const buddy=missing.length===1?missing[0]:
          missing.length?missing.find(q=>q.moving&&!q.stun&&roads.within(me,q,2.4*speed)):
          game.girls.find((q,i)=>q.moving&&!q.stun&&!teammates.get(game)!.has(i as Seat)&&roads.within(me,q,2.4*speed))
        const cutsIn=buddy&&sameRoad(me,buddy)&&reserved.some(p=>sameRoad(buddy,p)&&
          distance(me,p)<distance(me,buddy)&&distance(buddy,p)<distance(me,buddy))
        if(buddy?.moving&&!buddy.stun&&!cutsIn&&this.volunteer(buddy,game.time+2,false)){
          go(buddy)
          this.delay=.28
          if(roads.within(me,buddy,7))this.meetAfter=game.time+8
          return
        }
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
                  treat: number, reverse: boolean, depth: number, cutsIn=false) {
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
          if(reserved.length&&reserved.includes(o)){
            if(d<8&&roads.within(o,q,8))cutsIn=true
            continue
          }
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
          if (to !== p.a) look({ ...end, a: p.b, b: to }, travelled + step, progress, risk, treat, reverse, depth + 1, cutsIn)
        }
        return
      }
      const gain = gap(q) - start
      const escape = gain - Math.max(0, progress) - (deadEnd && length < horizon * 1.4 ? 12 : 0)
      const pursue = .68 * progress - .32 * gain
      const merit = (roaming ? escape : pursue) + treat * speed * (playful ? 3.2 : 1.1)
        - (cutsIn ? speed*10 : 0)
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
    if (!roaming && !reserved.length && (start < pace * .94 || game.landing && danger < .3)) aim = target
    const oldDirection = me.b
    go(aim)
    if (oldDirection !== me.b) this.lastTurn = game.time

    const escapeDash = danger > .3
    const grabDash = crown && start > 9 && start < 3 * speed
    if (!coop && game.time > 2 && me.cooldown <= 0 && (escapeDash || grabDash) &&
        this.rand() < (leading ? .06 : .17)) game.input(this.seat, { type: 'dash' })
  }
}
