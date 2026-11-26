const API = '/api/compromissos';
const $ = id => document.getElementById(id);
let compromissoEditando = null;

function adicionarLinhaPessoa(nome = '', email = '') {
  const linha = document.createElement('div'); linha.className = 'pessoa-linha';
  linha.innerHTML = '<input class="nome-pessoa" placeholder="Nome da pessoa" required><input class="email-pessoa" type="email" placeholder="E-mail (opcional)"><button type="button" aria-label="Remover pessoa">Remover</button>';
  linha.querySelector('.nome-pessoa').value = nome;
  linha.querySelector('.email-pessoa').value = email;
  linha.querySelector('button').addEventListener('click', () => linha.remove());
  $('listaPessoas').appendChild(linha);
}
function coletarPessoas() {
  return [...document.querySelectorAll('.pessoa-linha')].map(l => ({
    nome: l.querySelector('.nome-pessoa').value.trim(), email: l.querySelector('.email-pessoa').value.trim()
  })).filter(p => p.nome);
}
function limparFormulario() {
  $('formCompromisso').reset(); $('listaPessoas').innerHTML = '';
  compromissoEditando = null; $('formTitulo').textContent = 'Novo compromisso';
  $('salvar').textContent = 'Cadastrar compromisso'; $('cancelar').classList.add('oculto');
}
function dataLocal(valor) {
  const d = new Date(valor);
  return d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}
async function requisicao(url, opcoes = {}) {
  const resposta = await fetch(url, { headers: {'Content-Type':'application/json'}, ...opcoes });
  const dados = await resposta.json().catch(() => ({}));
  if (!resposta.ok) throw new Error(dados.erro || 'Ocorreu um erro na operação.');
  return dados;
}
async function carregarCompromissos() {
  const area = $('compromissos'); area.innerHTML = '<p class="vazio">Carregando...</p>';
  try {
    const itens = await requisicao(API); area.innerHTML = '';
    if (!itens.length) { area.innerHTML = '<p class="vazio">Nenhum compromisso cadastrado.</p>'; return; }
    itens.forEach(c => {
      const card = document.createElement('article'); card.className = 'compromisso';
      const titulo = document.createElement('h3'); titulo.textContent = c.titulo;
      const data = document.createElement('p'); data.className = 'data'; data.textContent = dataLocal(c.dataHorario);
      const desc = document.createElement('p'); desc.className = 'descricao'; desc.textContent = c.descricao || 'Sem descrição.';
      const subtitulo = document.createElement('strong'); subtitulo.textContent = 'Pessoas envolvidas:';
      const ul = document.createElement('ul'); ul.className = 'envolvidos';
      (c.pessoas || []).forEach(p => {
        const li = document.createElement('li'); li.textContent = p.nome + (p.email ? ` (${p.email})` : '');
        const remover = document.createElement('button'); remover.className = 'secundario'; remover.textContent = 'Excluir desta agenda';
        remover.addEventListener('click', () => excluirPessoa(c._id, p._id)); li.append(' ', remover); ul.appendChild(li);
      });
      if (!(c.pessoas || []).length) { const li = document.createElement('li'); li.textContent = 'Nenhuma pessoa vinculada.'; ul.appendChild(li); }
      const botoes = document.createElement('div'); botoes.className = 'botoes';
      const editar = document.createElement('button'); editar.className = 'editar'; editar.textContent = 'Editar título/descrição'; editar.onclick = () => editarCompromisso(c);
      const pessoas = document.createElement('button'); pessoas.className = 'secundario'; pessoas.textContent = 'Alterar pessoas'; pessoas.onclick = () => alterarPessoas(c);
      const excluir = document.createElement('button'); excluir.className = 'excluir'; excluir.textContent = 'Excluir compromisso'; excluir.onclick = () => excluirCompromisso(c._id);
      botoes.append(editar, pessoas, excluir); card.append(titulo, data, desc, subtitulo, ul, botoes); area.appendChild(card);
    });
  } catch (e) { area.innerHTML = `<p class="erro">${e.message}</p>`; }
}
function editarCompromisso(c) {
  compromissoEditando = c._id; $('formTitulo').textContent = 'Alterar título e descrição';
  $('titulo').value = c.titulo; $('descricao').value = c.descricao || '';
  $('dataHorario').value = new Date(c.dataHorario).toISOString().slice(0,16);
  $('dataHorario').disabled = true; $('listaPessoas').innerHTML = '';
  $('salvar').textContent = 'Salvar alterações'; $('cancelar').classList.remove('oculto');
  window.scrollTo({top:0,behavior:'smooth'});
}
async function alterarPessoas(c) {
  const atual = (c.pessoas || []).map(p => `${p.nome}${p.email ? ' <'+p.email+'>' : ''}`).join('\n');
  const texto = prompt('Informe as pessoas (uma por linha), no formato Nome | email. A lista atual será substituída:', atual);
  if (texto === null) return;
  const pessoas = texto.split('\n').map(l => { const [nome, email=''] = l.split('|'); return {nome:nome.trim(), email:email.trim()}; }).filter(p => p.nome);
  try { await requisicao(`${API}/${c._id}/pessoas`, {method:'PUT', body:JSON.stringify({pessoas})}); await carregarCompromissos(); }
  catch(e) { alert(e.message); }
}
async function excluirPessoa(id, pessoaId) {
  if (!confirm('Excluir esta pessoa somente deste compromisso?')) return;
  try { await requisicao(`${API}/${id}/pessoas/${pessoaId}`, {method:'DELETE'}); await carregarCompromissos(); }
  catch(e) { alert(e.message); }
}
async function excluirCompromisso(id) {
  if (!confirm('Deseja realmente excluir este compromisso?')) return;
  try { await requisicao(`${API}/${id}`, {method:'DELETE'}); await carregarCompromissos(); }
  catch(e) { alert(e.message); }
}
$('formCompromisso').addEventListener('submit', async e => {
  e.preventDefault();
  const dados = {dataHorario:$('dataHorario').value, titulo:$('titulo').value, descricao:$('descricao').value, pessoas:coletarPessoas()};
  try {
    if (compromissoEditando) await requisicao(`${API}/${compromissoEditando}`, {method:'PATCH', body:JSON.stringify(dados)});
    else await requisicao(API, {method:'POST', body:JSON.stringify(dados)});
    $('dataHorario').disabled = false; limparFormulario(); await carregarCompromissos();
  } catch(e) { alert(e.message); }
});
$('adicionarPessoa').addEventListener('click', () => adicionarLinhaPessoa());
$('cancelar').addEventListener('click', () => { $('dataHorario').disabled = false; limparFormulario(); });
$('atualizar').addEventListener('click', carregarCompromissos);
carregarCompromissos();