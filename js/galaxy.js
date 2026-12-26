/* A single inclined disk. The camera, scan and focus rectangles all use the same
   projection. Everything derives from the scroll position, including motion blur. */
(() => {
  'use strict';
  const {sin, cos, PI, pow, abs, max, min, round, sqrt} = Math;
  const {E, lerp, span, clamp} = FA.u;
  const tau = 2 * PI;
  const center = {x:720, y:476};
  const count = 18406;
  const radius = 548;
  const hits = [
    {angle:3.40, at:.59},
    {angle:1.49, at:.36},
    {angle:-.42, at:.79}
  ];
  const stars = [];
  const batches = Array.from({length:10},()=>[]);
  const ink = [];
  let colors, light, cool, warm;
  function setPalette(p) {
    light=document.documentElement.dataset.theme==='light';
    colors=light ? ['#e2e3e5','#cdd2db','#b6bfd0','#8da3cb','#6486b9','#5271aa','#405e99','#35425e','#292832','#1f1e1b'] :
      ['#232831','#303a4b','#415777','#5575a8','#7799d0','#92b4e5','#adc6ea','#ccdaec','#e2e4df',p.scan[0]];
    cool=light?'52,76,128':'110,157,240';
    warm=light?'44,52,74':'248,232,203';
  }

  function init(ranks) {
    let seed=9417;
    const rand=()=>(seed=seed*16807%2147483647)/2147483647;
    const normal=()=>rand()+rand()+rand()-1.5;
    for(let i=0;i<count;i++) {
      const f=rand();
      const halo=f<.19, lane=f>.83;
      const r=pow(rand(),.97);
      // Two main arms with narrow fragments, dark lanes and a thicker central bulge.
      const winding=5.2*Math.log(1+4.5*r)-.84;
      const spread=normal()*(lane ? .12 : .44)+.07*sin(r*48);
      const angle=halo ? rand()*tau : winding+spread+(i%2)*PI+(lane ? .39 : 0);
      const z=normal()*(halo ? 238 : (lane ? 12 : 30)+48*pow(1-r,6));
      const lum=rand();
      stars.push({r,angle,z,halo,lane,lum,lag:rand()*.12,
        size:.48+1.5*pow(rand(),4)+(halo ? 1.12*pow(rand(),8):0),
        phase:rand()*tau, speed:.74+.46/(r+.29)});
    }
    for(const rank of ranks) {
      const src=FA.matchInk[rank];
      const dots=[];
      for(let j=0;j<src.length;j+=2) dots.push({x:src.charCodeAt(j)-115,y:src.charCodeAt(j+1)-115});
      ink.push(dots);
    }
  }

  function glow(ctx,x,y,r,rgb,opacity,aspect) {
    if(opacity<.001)return;
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(1,aspect);
    const g=ctx.createRadialGradient(0,0,0,0,0,r);
    g.addColorStop(0,'rgba('+rgb+','+opacity+')');
    g.addColorStop(.34,'rgba('+rgb+','+opacity*.38+')');
    g.addColorStop(1,'rgba('+rgb+',0)');
    ctx.fillStyle=g;
    ctx.fillRect(-r,-r,r*2,r*2);
    ctx.restore();
  }

  const ease=(t,a,b)=>E.smooth(span(t,a,b));
  function camera(burst,scan,collect,drift) {
    const open=ease(burst,.05,.96);
    const approach=ease(collect,0,.81);
    const roll=lerp(-.5,-.30,open)+.44*scan-.32*approach;
    const ratio=.23+.20*open+.165*sin(scan*PI*1.25)-.11*approach;
    return {
      roll, c:cos(roll), s:sin(roll), ratio, depth:sqrt(1-ratio*ratio),
      spin:1.12*(1-drift)+.88*(1-scan)-.45*collect,
      distance:1590-240*drift-1250*approach,
      y:center.y-32*drift+29*approach, approach, open
    };
  }

  // Perspective projection, with positive depth pointing toward the viewer.
  function project(cam,angle,r,z,out) {
    const x=cos(angle)*r, v=sin(angle)*r;
    const y=v*cam.ratio-z*cam.depth;
    const depth=v*cam.depth+z*cam.ratio;
    const scale=1340/max(24,cam.distance-depth);
    out.x=center.x+(cam.c*x-cam.s*y)*scale;
    out.y=cam.y+(cam.s*x+cam.c*y)*scale;
    out.k=scale;
    return out;
  }

  function sweep(ctx,cam,scan) {
    if(scan<=0 || scan>=1)return;
    const opacity=ease(scan,0,.08)*(1-ease(scan,.9,1));
    const p={};
    const rr=radius*scan;
    ctx.save();
    ctx.strokeStyle=colors[7];
    ctx.beginPath();
    for(let i=0;i<=200;i++) {
      project(cam,i*tau/200,rr,0,p);
      ctx.lineTo(p.x,p.y);
    }
    ctx.closePath();
    for(const [size,a] of [[13,.045],[5,.09],[1.25,.74]]) {
      ctx.globalAlpha=opacity*a;
      ctx.lineWidth=size;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.globalAlpha=opacity*.66;
    ctx.lineWidth=1.3;
    for(let i=0;i<120;i++) {
      const angle=tau*i/120;
      project(cam,angle,rr+4,0,p);
      ctx.moveTo(p.x,p.y);
      project(cam,angle,rr+(i%10===0?15:7),0,p);
      ctx.lineTo(p.x,p.y);
    }
    ctx.stroke();
    ctx.restore();
  }

  function field(ctx,cam,burst,scan,collect,px) {
    const launch=ease(burst,0,.23);
    const remaining=1-ease(collect,.39,.89);
    if(!remaining)return;
    const p={};
    ctx.save();
    ctx.translate(center.x,cam.y);
    ctx.rotate(cam.roll);
    const energy=cam.open*(1-cam.approach);
    glow(ctx,0,0,610,cool,.16*energy,cam.ratio);
    glow(ctx,0,0,213,cool,.25*energy,cam.ratio);
    glow(ctx,0,0,72,warm,.55*energy,.48);
    if (burst<.23) {
      const pulse=E.out(span(burst,0,.23));
      ctx.strokeStyle=colors[5];
      ctx.globalAlpha=.48*(1-pulse);
      ctx.lineWidth=1.5;
      ctx.beginPath();
      ctx.ellipse(0,0,6+72*pulse,6+61*pulse,0,0,tau);
      ctx.stroke();
    }
    ctx.restore();
    // The faint plane beneath the dots has the same winding and perspective.
    // Draw the broadest passes first, leaving the narrow lanes visible.
    if (energy>.01) {
      const pt={};
      ctx.save();
      ctx.lineCap="round";
      ctx.strokeStyle=colors[3];
      for(let arm=0;arm<2;arm++) {
        ctx.beginPath();
        for(let j=0;j<=125;j++) {
          const r=j/125;
          const a=5.2*Math.log(1+4.5*r)-.84+arm*PI+cam.spin*(.74+.46/(r+.29));
          project(cam,a,r*radius*cam.open,0,pt);
          ctx.lineTo(pt.x,pt.y);
        }
        for(const width of [100,70,45,30,17]) {
          ctx.lineWidth=width;
          ctx.globalAlpha=energy*.029;
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    sweep(ctx,cam,scan);
    const activation=ease(scan,0,.12)*(1-ease(scan,.9,1));
    const punch=sin(PI*cam.approach);
    const minSize=.42/px;
    for(const q of stars) {
      if(burst<=q.lag)continue;
      const growth=ease(burst,q.lag,.86+q.lag);
      const spin=q.angle+cam.spin*q.speed;
      project(cam,spin,q.r*radius*growth,q.z*growth,p);
      if(p.x<0 || p.x>1440 || p.y<0 || p.y>900)continue;
      const band=activation*max(0,1-abs(scan-q.r)*21);
      const twinkle=.09*sin(q.phase+cam.spin*5);
      const lum=.12+.48*q.lum+.18*(1-q.r)+(q.lane ? .16 : 0)-(q.halo ? .17 : 0)+twinkle;
      const depth=1.08+.30*(p.k-1);
      const energy=clamp(lum+band*.5+.26*pow(1-q.r,6));
      const k=min(1.85,sqrt(p.k));
      const d=max(minSize,q.size*(.66+energy*.44)*k*min(1.4,depth))*(1+.52*band)*launch;
      if(d<.13)continue;
      const level=round(clamp(energy*lerp(.27,1,cam.open)*remaining)*9);
      if(!level && collect>.62)continue;
      const stretch=punch*max(0,p.k-1.4);
      batches[level].push(p.x,p.y,d,stretch);
    }
    ctx.save();
    ctx.globalAlpha=remaining;
    batches.forEach((b,i)=>{
      ctx.beginPath();
      ctx.fillStyle=colors[i];
      for(let j=0;j<b.length;j+=4) {
        const x=b[j],y=b[j+1],r=b[j+2],v=b[j+3];
        if(v>.28) {
          // Short, round-ended exposures on close particles only.
          const dx=x-center.x,dy=y-cam.y;
          const len=sqrt(dx*dx+dy*dy)||1;
          const reach=min(.058,.009*v);
          const w=min(1,r*.58);
          ctx.moveTo(x+dy*w/len,y-dx*w/len);
          ctx.lineTo(x+dx*w/len,y+dy*w/len);
          ctx.lineTo(x-dy*w/len,y+dx*w/len);
          ctx.lineTo(x-dx*reach-dy*w/len,y-dy*reach+dx*w/len);
          ctx.lineTo(x-dx*(reach+w/len),y-dy*(reach+w/len));
          ctx.lineTo(x-dx*reach+dy*w/len,y-dy*reach-dx*w/len);
          ctx.closePath();
        } else if(r*px<.94)ctx.rect(x-r,y-r,2*r,2*r);
        else {ctx.moveTo(x+r,y);ctx.arc(x,y,r,0,tau)}
      }
      ctx.fill();
      b.length=0;
    });
    ctx.restore();
  }

  // Crop marks around selected listings become the image area of each card.
  function focus(ctx,cam,scan,collect,i,slot,y,px) {
    const hit=hits[i];
    if(scan<hit.at)return;
    const lock=ease(scan,hit.at,hit.at+.065);
    const delay=[.02,0,.04][i];
    const align=ease(collect,.02+delay,.36+delay);
    const open=ease(collect,.29+delay,.57+delay);
    const resolve=ease(collect,.49+delay,.91+delay);
    const p=project(cam,hit.angle+cam.spin*(.74+.46/(hit.at+.29)),hit.at*radius,0,{});
    const x=lerp(p.x,slot,align);
    const cy=lerp(p.y,y,align);
    const half=lerp(37-16*lock,127,open);
    const notch=lerp(9,17,open);
    ctx.save();
    ctx.translate(x,cy);
    ctx.globalAlpha=lock;
    // Protect the small match markers against the high-density central bulge.
    const backing=light?'250,249,245':'11,13,18';
    glow(ctx,0,0,55,backing,.98*(1-open),1);
    if(open>0) {
      ctx.fillStyle=light?'#faf9f5':'#141413';
      ctx.globalAlpha=.96*open;
      ctx.fillRect(-half,-half,2*half,2*half);
    }
    ctx.globalAlpha=lock*(1-ease(collect,.89,1));
    ctx.strokeStyle=colors[8];
    ctx.lineWidth=max(1.7,1.1/px);
    ctx.beginPath();
    for(const a of [-1,1])for(const b of [-1,1]) {
      ctx.moveTo(a*(half-notch),b*half);
      ctx.lineTo(a*half,b*half);
      ctx.lineTo(a*half,b*(half-notch));
    }
    ctx.stroke();
    // The selected dot flattens into a thin line. Its two edges expose the
    // monochrome drawing in both directions from that same center point.
    const line=ease(open,.08,.80);
    const w=lerp(max(6.5,2.8/px),116,line);
    const h=lerp(max(6.5,2.8/px),max(.84,.6/px),line);
    if(!resolve) {
      ctx.globalAlpha=lock;
      glow(ctx,0,0,36,cool,.36*(1-line),1);
      ctx.fillStyle=colors[9];
      ctx.beginPath();
      ctx.roundRect(-w,-h,2*w,2*h,h);
      ctx.fill();
    } else {
      const cut=118*resolve;
      ctx.globalAlpha=1;
      ctx.fillStyle=colors[9];
      const s=max(.96,.56/px);
      ctx.beginPath();
      for(const dot of ink[i]) {
        if(abs(dot.y)>cut)continue;
        ctx.rect(dot.x-s/2,dot.y-s/2,s,s);
      }
      ctx.fill();
      ctx.globalAlpha=1-ease(resolve,.73,1);
      for(const side of [-1,1]) {
        glow(ctx,0,side*cut,124,cool,.26,.1);
        ctx.fillStyle=colors[6];
        ctx.fillRect(-w,side*cut-h,2*w,h*2);
      }
    }
    ctx.restore();
  }

  function draw(ctx,{burst,scan,collect,slots,imageY,ranks,px,drift}) {
    if(!stars.length)init(ranks);
    const cam=camera(burst,scan,collect,drift);
    field(ctx,cam,burst,scan,collect,px);
    hits.forEach((_,i)=>focus(ctx,cam,scan,collect,i,slots[i],imageY,px));
  }
  FA.galaxy={draw,setPalette,center,matchScan:i=>hits[i].at,count};
})();
