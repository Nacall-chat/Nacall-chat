import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {clampSlide,nextLabel,pendingNovidades} from '../src/lib/novidades';
import type {Aviso} from '../src/lib/avisos';

const aviso=(id:string,date:string):Aviso=>({id,date,title:`Título ${id}`,text:'Texto da novidade para quem usa.'});

test('novidades: o botão vira "Fechar" só no último passo e a navegação respeita os limites',()=>{
 for(let i=0;i<2;i++)assert.equal(nextLabel(i,3),'Próximo');
 assert.equal(nextLabel(2,3),'Fechar');
 assert.equal(clampSlide(-1,3),0);assert.equal(clampSlide(99,3),2);assert.equal(clampSlide(1,3),1);
 assert.equal(clampSlide(5,0),0,'lista vazia não quebra');
});

test('novidades: a janela abre só com o que está no ar, ainda não visto, e da mais antiga para a mais nova',()=>{
 const list=[aviso('pr-153','2026-11-29T10:00:00Z'),aviso('pr-148','2026-11-28T10:00:00Z'),aviso('pr-142','2026-11-27T10:00:00Z')];
 assert.deepEqual(pendingNovidades(list,[]).map(a=>a.id),['pr-142','pr-148','pr-153']);
 assert.deepEqual(pendingNovidades(list,['pr-148']).map(a=>a.id),['pr-142','pr-153'],'o que já foi visto (na janela ou no sino) não volta');
 assert.deepEqual(pendingNovidades(list,['pr-142','pr-148','pr-153']),[],'tudo visto: a janela não abre');
});

test('novidades: conta nova não recebe novidade publicada antes de existir',()=>{
 const list=[aviso('velha','2026-11-20T10:00:00Z'),aviso('nova','2026-11-29T10:00:00Z')];
 assert.deepEqual(pendingNovidades(list,[],'2026-11-25T00:00:00Z').map(a=>a.id),['nova']);
 assert.deepEqual(pendingNovidades(list,[],'data inválida').map(a=>a.id),['velha','nova'],'sem data confiável, mostra tudo que está no ar');
});

test('novidades: a janela vem do banco (sem slides fixos) e conversa com o sino',async()=>{
 const src=await readFile(new URL('../src/components/shell/whats-new.tsx',import.meta.url),'utf8');
 assert.match(src,/fetchAvisos\(db\)/,'lê a tabela product_updates');
 assert.doesNotMatch(src,/whatsNewSlides|UPDATE_ID/,'sem lista fixa no código');
 assert.match(src,/avisosKey\(userId\)/,'vista = mesma lista de lidos do sino');
 const bell=await readFile(new URL('../src/components/shell/notification-bell.tsx',import.meta.url),'utf8');
 assert.match(bell,/READ_EVENT/,'o sino tira a bolinha quando a janela marca como vista');
 assert.match(bell,/openSlides\(aviso\.id\)/,'"Ver em destaque" abre a janela na novidade escolhida');
});
