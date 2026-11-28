const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
require('../dist/atomic-protocol.js');

test('artwork follows the selected linked video and falls back for absent or invalid media',()=>{
  const videoId='bilibili.video',searchId='bilibili.search';
  const thumbnail='http://i1.hdslb.com/bfs/archive/frame.jpg';
  const link={from:searchId,field:'id',to:videoId,param:'id'};
  const scope=vm.createContext({
    URL,cliToolId:globalThis.AtomicProtocol.toolId,S:{links:[link]},results:{[videoId]:[{id:'BV1',thumbnail}]},status:{[videoId]:'ready'},
    document:{addEventListener(){}},$:()=>({addEventListener(){}})
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/atomic-live.js'),'utf8'),scope);
  const {artworkURL,liveArtwork}=scope;
  assert.equal(liveArtwork(searchId,{id:'BV1'}),thumbnail.replace('http:','https:'));
  assert.equal(liveArtwork(searchId,{id:'BV2'}),undefined);
  scope.status[videoId]='loading';
  assert.equal(liveArtwork(searchId,{id:'BV1'}),undefined);
  scope.status[videoId]='ready';scope.S.links=[];
  assert.equal(liveArtwork(searchId,{id:'BV1'}),undefined);
  assert.equal(artworkURL({thumbnail:'javascript:bad',cover:'//images.example.org/cover.jpg'}),'https://images.example.org/cover.jpg');
  assert.equal(artworkURL({image:'data:text/html,x',url:'https://example.org/video'}),undefined);
  assert.equal(artworkURL({thumbnail:'https://u:p@example.org/cover.jpg'}),undefined);
});

test('rail selection distinguishes two destinations served by the same train',()=>{
  const scope=vm.createContext({document:{addEventListener(){}},$:()=>({addEventListener(){}})});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/atomic-live.js'),'utf8'),scope);
  const leg={train_no:'24000C255105',from:'北京南',to:'天津',date:'2026-11-27'};
  assert.equal(scope.recordKey(leg),scope.recordKey({...leg}));
  for(const change of [{to:'滨海'},{from:'北京'},{date:'2026-11-28'}]){
    assert.notEqual(scope.recordKey(leg),scope.recordKey({...leg,...change}));
  }
  assert.equal(scope.recordKey({id:'BV1'}),'BV1');
});
