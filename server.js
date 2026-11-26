const express = require('express');
const path = require('path');
const mongoose = require('mongoose');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const pessoaSchema = new mongoose.Schema({
  nome: { type: String, required: true, trim: true },
  email: { type: String, trim: true, default: '' }
}, { timestamps: true });

const compromissoSchema = new mongoose.Schema({
  dataHorario: { type: Date, required: true },
  titulo: { type: String, required: true, trim: true, maxlength: 120 },
  descricao: { type: String, default: '' },
  pessoas: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Pessoa' }]
}, { timestamps: true });

const Pessoa = mongoose.model('Pessoa', pessoaSchema);
const Compromisso = mongoose.model('Compromisso', compromissoSchema);

function erro(res, status, mensagem) {
  return res.status(status).json({ erro: mensagem });
}

function validarPessoas(pessoas) {
  return Array.isArray(pessoas) ? pessoas.filter(p => p && typeof p.nome === 'string' && p.nome.trim()) : [];
}

async function criarPessoas(pessoas) {
  const validas = validarPessoas(pessoas).map(p => ({
    nome: p.nome.trim(), email: typeof p.email === 'string' ? p.email.trim() : ''
  }));
  return validas.length ? Pessoa.insertMany(validas) : [];
}

async function buscarCompromisso(id) {
  if (!mongoose.isValidObjectId(id)) return null;
  return Compromisso.findById(id).populate('pessoas', 'nome email').lean();
}

// Lista os compromissos com os documentos de pessoas relacionados.
app.get('/api/compromissos', async (req, res) => {
  try {
    const compromissos = await Compromisso.find()
      .sort({ dataHorario: 1 }).populate('pessoas', 'nome email').lean();
    res.json(compromissos);
  } catch (e) {
    console.error(e);
    erro(res, 500, 'Não foi possível listar os compromissos.');
  }
});

// Cadastra o compromisso e cria cada pessoa como documento independente.
app.post('/api/compromissos', async (req, res) => {
  try {
    const { dataHorario, titulo, descricao = '', pessoas = [] } = req.body;
    if (!dataHorario || !titulo?.trim()) return erro(res, 400, 'Data/horário e título são obrigatórios.');
    const novasPessoas = await criarPessoas(pessoas);
    const compromisso = await Compromisso.create({
      dataHorario: new Date(dataHorario), titulo: titulo.trim(), descricao,
      pessoas: novasPessoas.map(p => p._id)
    });
    res.status(201).json(await buscarCompromisso(compromisso._id));
  } catch (e) {
    console.error(e);
    erro(res, 400, 'Dados inválidos para cadastrar o compromisso.');
  }
});

// Altera o título e a descrição sem modificar data/horário ou participantes.
app.patch('/api/compromissos/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return erro(res, 404, 'Compromisso não encontrado.');
    const { titulo, descricao } = req.body;
    if (!titulo?.trim()) return erro(res, 400, 'O título é obrigatório.');
    const compromisso = await Compromisso.findByIdAndUpdate(
      req.params.id, { $set: { titulo: titulo.trim(), descricao: descricao || '' } },
      { new: true, runValidators: true }
    );
    if (!compromisso) return erro(res, 404, 'Compromisso não encontrado.');
    res.json(await buscarCompromisso(req.params.id));
  } catch (e) {
    console.error(e);
    erro(res, 400, 'Não foi possível alterar o compromisso.');
  }
});

app.put('/api/compromissos/:id/pessoas', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return erro(res, 404, 'Compromisso não encontrado.');
    const compromisso = await Compromisso.findById(req.params.id);
    if (!compromisso) return erro(res, 404, 'Compromisso não encontrado.');
    const pessoasAntigas = compromisso.pessoas;
    const novasPessoas = await criarPessoas(req.body.pessoas || []);
    compromisso.pessoas = novasPessoas.map(p => p._id);
    await compromisso.save();
    await Pessoa.deleteMany({ _id: { $in: pessoasAntigas } });
    res.json(await buscarCompromisso(req.params.id));
  } catch (e) {
    console.error(e);
    erro(res, 400, 'Não foi possível atualizar as pessoas.');
  }
});

// Exclui uma pessoa deste compromisso
app.delete('/api/compromissos/:id/pessoas/:pessoaId', async (req, res) => {
  try {
    const { id, pessoaId } = req.params;
    if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(pessoaId))
      return erro(res, 404, 'Pessoa ou compromisso não encontrado nesta relação.');
    const compromisso = await Compromisso.findOneAndUpdate(
      { _id: id, pessoas: pessoaId }, { $pull: { pessoas: pessoaId } }, { new: true }
    );
    if (!compromisso) return erro(res, 404, 'Pessoa ou compromisso não encontrado nesta relação.');
    await Pessoa.findByIdAndDelete(pessoaId);
    res.json(await buscarCompromisso(id));
  } catch (e) {
    console.error(e);
    erro(res, 400, 'Não foi possível remover a pessoa.');
  }
});

// Exclui o compromisso e seus documentos de pessoas associados.
app.delete('/api/compromissos/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return erro(res, 404, 'Compromisso não encontrado.');
    const compromisso = await Compromisso.findByIdAndDelete(req.params.id);
    if (!compromisso) return erro(res, 404, 'Compromisso não encontrado.');
    await Pessoa.deleteMany({ _id: { $in: compromisso.pessoas } });
    res.json({ mensagem: 'Compromisso excluído com sucesso.' });
  } catch (e) {
    console.error(e);
    erro(res, 400, 'Não foi possível excluir o compromisso.');
  }
});

const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/agenda';

mongoose.connect(MONGODB_URI)
  .then(() => {
    console.log('Conectado ao MongoDB.');
    app.listen(PORT, () => console.log(`Agenda disponível em http://localhost:${PORT}`));
  })
  .catch(err => {
    console.error('Não foi possível conectar ao MongoDB:', err.message);
    process.exit(1);
  });