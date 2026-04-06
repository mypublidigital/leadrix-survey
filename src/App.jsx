import React, { useState, useEffect } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, collection, addDoc, onSnapshot, serverTimestamp, query, orderBy } from 'firebase/firestore';
import { CheckCircle, Lock, ChevronRight, FileText, ArrowLeft, LogOut } from 'lucide-react';

// ============================================================================
// FIREBASE SETUP (Pronto para Vercel)
// No Vercel, você pode substituir `__firebase_config` pelas suas credenciais reais.
// Ex: const firebaseConfig = { apiKey: "...", authDomain: "...", projectId: "..." };
// ============================================================================
let app, auth, db, appId;

// Configuração REAL do Firebase
const firebaseConfig = {
  apiKey: "AIzaSyBRMRkMLB25myyOciPgBvRoWH9zOspBuq4",
  authDomain: "leadrix-survey-venda-mais.firebaseapp.com",
  projectId: "leadrix-survey-venda-mais",
  storageBucket: "leadrix-survey-venda-mais.firebasestorage.app",
  messagingSenderId: "110275443316",
  appId: "1:110275443316:web:ab5aabea016ecda587af21"
};

app = initializeApp(firebaseConfig);
auth = getAuth(app);
db = getFirestore(app);
appId = 'leadrix-survey';


// ============================================================================
// COMPONENTES DE UI REUTILIZÁVEIS
// ============================================================================

const Card = ({ title, description, children }) => (
  <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 md:p-8 mb-6">
    <h3 className="text-xl font-semibold text-gray-900 mb-2">{title}</h3>
    {description && <p className="text-gray-500 mb-6 text-sm">{description}</p>}
    <div className="space-y-6">
      {children}
    </div>
  </div>
);

const RadioGroup = ({ question, options, value, onChange }) => (
  <div>
    <p className="font-medium text-gray-800 mb-3">{question}</p>
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      {options.map((opt) => (
        <button
          key={opt}
          type="button"
          onClick={() => onChange(opt)}
          className={`px-4 py-3 rounded-lg border text-left transition-all duration-200 ${value === opt
            ? 'bg-gray-900 text-white border-gray-900 shadow-md'
            : 'bg-gray-50 text-gray-700 border-gray-300 hover:border-gray-500 hover:bg-gray-100'
            }`}
        >
          {opt}
        </button>
      ))}
    </div>
  </div>
);

const TextInput = ({ question, value, onChange, placeholder, isNumber }) => (
  <div>
    <p className="font-medium text-gray-800 mb-3">{question}</p>
    <input
      type={isNumber ? "number" : "text"}
      value={value || ''}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder || "Digite sua resposta..."}
      className="w-full px-4 py-3 rounded-lg border border-gray-300 bg-gray-50 text-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent transition-all"
    />
  </div>
);

const TextArea = ({ question, value, onChange, placeholder }) => (
  <div>
    <p className="font-medium text-gray-800 mb-3">{question}</p>
    <textarea
      value={value || ''}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder || "Digite sua resposta..."}
      rows={4}
      className="w-full px-4 py-3 rounded-lg border border-gray-300 bg-gray-50 text-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent transition-all"
    />
  </div>
);

const CheckboxGroup = ({ question, options, selectedValues, onChange }) => {
  const toggleSelection = (opt) => {
    const current = selectedValues || [];
    if (current.includes(opt)) {
      onChange(current.filter(item => item !== opt));
    } else {
      onChange([...current, opt]);
    }
  };

  return (
    <div>
      <p className="font-medium text-gray-800 mb-3">{question}</p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {options.map((opt) => {
          const isSelected = (selectedValues || []).includes(opt);
          return (
            <button
              key={opt}
              type="button"
              onClick={() => toggleSelection(opt)}
              className={`px-4 py-3 rounded-lg border flex items-center justify-between transition-all duration-200 ${isSelected
                ? 'bg-gray-900 text-white border-gray-900 shadow-md'
                : 'bg-gray-50 text-gray-700 border-gray-300 hover:border-gray-500 hover:bg-gray-100'
                }`}
            >
              <span>{opt}</span>
              {isSelected && <CheckCircle size={18} className="text-white" />}
            </button>
          )
        })}
      </div>
    </div>
  );
}

// ============================================================================
// MAIN APP COMPONENT
// ============================================================================

export default function App() {
  const [user, setUser] = useState(null);
  const [view, setView] = useState('survey'); // 'survey', 'success', 'adminLogin', 'adminDashboard'
  const [answers, setAnswers] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Admin Login State
  const [adminPassword, setAdminPassword] = useState('');
  const [adminError, setAdminError] = useState('');

  // Dashboard State
  const [responses, setResponses] = useState([]);
  const [selectedResponse, setSelectedResponse] = useState(null);

  // Inicializa a Autenticação (Firebase)
  useEffect(() => {
    if (!auth) return;

    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (error) {
        console.error("Erro ao autenticar:", error);
      }
    };

    initAuth();
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });

    return () => unsubscribe();
  }, []);

  // Busca de Dados para o Dashboard
  useEffect(() => {
    if (view === 'adminDashboard' && user && db) {
      const responsesRef = collection(db, 'artifacts', appId, 'public', 'data', 'survey_responses');

      const unsubscribe = onSnapshot(responsesRef, (snapshot) => {
        const data = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));

        // Ordenação manual por data, do mais recente pro mais antigo
        data.sort((a, b) => {
          if (!a.timestamp) return 1;
          if (!b.timestamp) return -1;
          return b.timestamp.toMillis() - a.timestamp.toMillis();
        });

        setResponses(data);
      }, (error) => {
        console.error("Erro ao buscar respostas:", error);
      });

      return () => unsubscribe();
    }
  }, [view, user]);

  const handleAnswer = (key, value) => {
    setAnswers(prev => ({ ...prev, [key]: value }));
  };

  const submitSurvey = async () => {
    if (!user || !db) {
      alert("Erro de conexão. Tente novamente.");
      return;
    }

    setIsSubmitting(true);
    try {
      const responsesRef = collection(db, 'artifacts', appId, 'public', 'data', 'survey_responses');
      await addDoc(responsesRef, {
        answers,
        timestamp: serverTimestamp(),
        userId: user.uid
      });
      setView('success');
      window.scrollTo(0, 0);
    } catch (error) {
      console.error("Erro ao enviar formulário:", error);
      alert("Ocorreu um erro ao salvar suas respostas. Tente novamente.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAdminLogin = (e) => {
    e.preventDefault();
    // Senha hardcoded simples para MVP
    if (adminPassword === 'leadrix') {
      setView('adminDashboard');
      setAdminError('');
    } else {
      setAdminError('Senha incorreta.');
    }
  };

  // ============================================================================
  // RENDERIZAÇÃO DAS TELAS
  // ============================================================================

  const renderHeader = () => (
    <header className="bg-gray-900 w-full py-6 flex justify-center items-center shadow-md relative">
      {/* Container escuro para destacar o logo negativado */}
      <div className="container mx-auto px-4 flex justify-between items-center">
        <div className="flex-1"></div>
        <img
          src="./LOGO_LEADRIX_Negativado_COR_RGB.png"
          alt="Leadrix Logo"
          className="h-10 md:h-12 object-contain"
          onError={(e) => {
            // Fallback text caso a imagem não carregue no preview
            e.target.style.display = 'none';
            e.target.nextSibling.style.display = 'block';
          }}
        />
        <div style={{ display: 'none' }} className="text-white text-2xl font-bold tracking-widest">
          LEADRIX
        </div>
        <div className="flex-1 flex justify-end">
          {view !== 'adminLogin' && view !== 'adminDashboard' && (
            <button
              onClick={() => setView('adminLogin')}
              className="text-gray-400 hover:text-white transition-colors p-2"
              title="Acesso Administrativo"
            >
              <Lock size={18} />
            </button>
          )}
          {view === 'adminDashboard' && (
            <button
              onClick={() => { setView('survey'); setAdminPassword(''); setSelectedResponse(null); }}
              className="text-gray-400 hover:text-white transition-colors flex items-center gap-2"
            >
              <LogOut size={18} /> <span className="hidden md:inline text-sm">Sair</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );

  const renderSurvey = () => (
    <div className="max-w-3xl mx-auto py-10 px-4 animate-in fade-in duration-500">
      <div className="mb-10 text-center">
        <h1 className="text-3xl font-bold text-gray-900 mb-4">Questionário Técnico</h1>
        <p className="text-gray-600 text-lg">
          Levantamento de decisões para arquitetura da plataforma Role Play + Copiloto.
        </p>
      </div>

      <form onSubmit={(e) => { e.preventDefault(); submitSurvey(); }}>

        <Card title="1. Estrutura do Método" description="Impacto direto em prompt + RAG + lógica">
          <RadioGroup
            question="O método de vendas de cada cliente é:"
            options={["Totalmente customizado", "Baseado em um template com ajustes"]}
            value={answers['q1_metodo']}
            onChange={(v) => handleAnswer('q1_metodo', v)}
          />
          <TextInput
            question="Quantas etapas de venda, em média, existem por cliente?"
            isNumber
            placeholder="Ex: 5"
            value={answers['q1_etapas']}
            onChange={(v) => handleAnswer('q1_etapas', v)}
          />
          <RadioGroup
            question="O método exige fluxos condicionais? (ex: caminhos diferentes dependendo da resposta do cliente)"
            options={["Sim", "Não"]}
            value={answers['q1_fluxos']}
            onChange={(v) => handleAnswer('q1_fluxos', v)}
          />
          <RadioGroup
            question="Existe necessidade de múltiplos métodos dentro do mesmo cliente? (ex: por produto, equipe ou canal)"
            options={["Sim", "Não"]}
            value={answers['q1_multiplos']}
            onChange={(v) => handleAnswer('q1_multiplos', v)}
          />
        </Card>

        <Card title="2. Base de Conhecimento" description="Principal driver de custo de LLM">
          <RadioGroup
            question="O método será alimentado por:"
            options={["Textos estruturados", "Documentos (PDF, PPT, etc.)", "Ambos"]}
            value={answers['q2_alimentacao']}
            onChange={(v) => handleAnswer('q2_alimentacao', v)}
          />
          <TextInput
            question="Em média, quantos documentos por cliente?"
            isNumber
            value={answers['q2_qtd_docs']}
            onChange={(v) => handleAnswer('q2_qtd_docs', v)}
          />
          <RadioGroup
            question="Esses documentos são:"
            options={["Curtos", "Médios", "Longos (playbooks extensos)"]}
            value={answers['q2_tamanho_docs']}
            onChange={(v) => handleAnswer('q2_tamanho_docs', v)}
          />
          <RadioGroup
            question="O agente precisa consultar múltiplos documentos ao mesmo tempo?"
            options={["Sim", "Não"]}
            value={answers['q2_multiplos_docs_simultaneos']}
            onChange={(v) => handleAnswer('q2_multiplos_docs_simultaneos', v)}
          />
          <RadioGroup
            question="O conteúdo muda com frequência? (impacta reprocessamento e custo)"
            options={["Sim", "Não"]}
            value={answers['q2_mudanca_frequencia']}
            onChange={(v) => handleAnswer('q2_mudanca_frequencia', v)}
          />
        </Card>

        <Card title="3. Role Play" description="Complexidade da Simulação">
          <RadioGroup
            question="A simulação será:"
            options={["Texto simples", "Com avaliação ao final", "Com avaliação em tempo real"]}
            value={answers['q3_simulacao']}
            onChange={(v) => handleAnswer('q3_simulacao', v)}
          />
          <TextInput
            question="Quantos cenários por cliente, em média?"
            isNumber
            value={answers['q3_qtd_cenarios']}
            onChange={(v) => handleAnswer('q3_qtd_cenarios', v)}
          />
          <RadioGroup
            question="Os cenários são:"
            options={["Fixos", "Gerados dinamicamente"]}
            value={answers['q3_tipo_cenarios']}
            onChange={(v) => handleAnswer('q3_tipo_cenarios', v)}
          />
          <RadioGroup
            question="A simulação precisa considerar múltiplas variáveis simultâneas? (persona + produto + etapa + objeção)"
            options={["Sim", "Não"]}
            value={answers['q3_multiplas_variaveis']}
            onChange={(v) => handleAnswer('q3_multiplas_variaveis', v)}
          />
          <RadioGroup
            question="Haverá uso de:"
            options={["Apenas texto", "Áudio/voz também"]}
            value={answers['q3_uso']}
            onChange={(v) => handleAnswer('q3_uso', v)}
          />
        </Card>

        <Card title="4. Copiloto" description="Complexidade de Uso">
          <RadioGroup
            question="O copiloto será usado:"
            options={["Apenas sob demanda (pergunta-resposta)", "Com sugestões proativas"]}
            value={answers['q4_uso']}
            onChange={(v) => handleAnswer('q4_uso', v)}
          />
          <RadioGroup
            question="Ele precisa:"
            options={["Apenas orientar", "Gerar textos completos (mensagens, propostas, etc.)"]}
            value={answers['q4_acao']}
            onChange={(v) => handleAnswer('q4_acao', v)}
          />
          <RadioGroup
            question="O copiloto deve considerar contexto estruturado? (ex: etapa da venda, tipo de cliente)"
            options={["Sim", "Não"]}
            value={answers['q4_contexto']}
            onChange={(v) => handleAnswer('q4_contexto', v)}
          />
          <RadioGroup
            question="Esse contexto será:"
            options={["Inserido manualmente", "Vindo de integração (CRM, etc.)"]}
            value={answers['q4_origem_contexto']}
            onChange={(v) => handleAnswer('q4_origem_contexto', v)}
          />
        </Card>

        <Card title="5. Memória e Histórico" description="Alto impacto de custo e arquitetura">
          <RadioGroup
            question="O sistema deve armazenar histórico de conversas:"
            options={["Por usuário", "Por cliente", "Ambos"]}
            value={answers['q5_historico']}
            onChange={(v) => handleAnswer('q5_historico', v)}
          />
          <RadioGroup
            question="O copiloto deve usar histórico para responder melhor?"
            options={["Sim", "Não"]}
            value={answers['q5_usar_historico']}
            onChange={(v) => handleAnswer('q5_usar_historico', v)}
          />
          <RadioGroup
            question="O histórico precisa ser:"
            options={["Apenas armazenado", "Pesquisável", "Analisado pela IA"]}
            value={answers['q5_tipo_historico']}
            onChange={(v) => handleAnswer('q5_tipo_historico', v)}
          />
          <RadioGroup
            question="O dashboard precisa de:"
            options={["Métricas simples (volume, uso)", "Análise qualitativa por IA (insights automáticos)"]}
            value={answers['q5_dashboard_tipo']}
            onChange={(v) => handleAnswer('q5_dashboard_tipo', v)}
          />
        </Card>

        <Card title="6. Dashboard e Inteligência" description="Custo contínuo de IA">
          <RadioGroup
            question="O dashboard terá:"
            options={["Apenas indicadores quantitativos", "Indicadores + análise por IA"]}
            value={answers['q6_dashboard']}
            onChange={(v) => handleAnswer('q6_dashboard', v)}
          />
          <RadioGroup
            question="A análise por IA será:"
            options={["Sob demanda (quando clicar)", "Automática (geração contínua de insights)"]}
            value={answers['q6_analise']}
            onChange={(v) => handleAnswer('q6_analise', v)}
          />
          <RadioGroup
            question="O agente analítico deve:"
            options={["Responder perguntas", "Gerar recomendações proativas"]}
            value={answers['q6_agente']}
            onChange={(v) => handleAnswer('q6_agente', v)}
          />
        </Card>

        <Card title="7. Volume de Uso" description="Define custo operacional real">
          <TextInput
            question="Quantos clientes ativos no primeiro momento?"
            isNumber
            value={answers['q7_clientes_ativos']}
            onChange={(v) => handleAnswer('q7_clientes_ativos', v)}
          />
          <TextInput
            question="Quantos usuários por cliente (média)?"
            isNumber
            value={answers['q7_usuarios_cliente']}
            onChange={(v) => handleAnswer('q7_usuarios_cliente', v)}
          />
          <TextInput
            question="Por usuário, estimativa mensal de sessões de role play:"
            isNumber
            value={answers['q7_sessoes_roleplay']}
            onChange={(v) => handleAnswer('q7_sessoes_roleplay', v)}
          />
          <TextInput
            question="Por usuário, estimativa mensal de interações com copiloto:"
            isNumber
            value={answers['q7_sessoes_copiloto']}
            onChange={(v) => handleAnswer('q7_sessoes_copiloto', v)}
          />
        </Card>

        <Card title="8. Integrações" description="Principal fonte de complexidade escondida">
          <CheckboxGroup
            question="Haverá integração com:"
            options={["CRM", "WhatsApp", "E-mail", "Nenhum"]}
            selectedValues={answers['q8_integracoes']}
            onChange={(v) => handleAnswer('q8_integracoes', v)}
          />
          <RadioGroup
            question="Essas integrações são:"
            options={["Obrigatórias no MVP", "Futuras"]}
            value={answers['q8_prazo_integracoes']}
            onChange={(v) => handleAnswer('q8_prazo_integracoes', v)}
          />
        </Card>

        <Card title="9. Arquitetura Multiempresa" description="Define o “tamanho” do sistema">
          <RadioGroup
            question="A plataforma será:"
            options={["Multiempresa (um sistema, vários clientes)", "Instâncias separadas por cliente"]}
            value={answers['q9_plataforma']}
            onChange={(v) => handleAnswer('q9_plataforma', v)}
          />
          <RadioGroup
            question="Haverá necessidade de isolamento rigoroso de dados?"
            options={["Sim", "Não"]}
            value={answers['q9_isolamento']}
            onChange={(v) => handleAnswer('q9_isolamento', v)}
          />
          <RadioGroup
            question="Controle de acesso por perfil?"
            options={["Sim", "Não"]}
            value={answers['q9_acesso_perfil']}
            onChange={(v) => handleAnswer('q9_acesso_perfil', v)}
          />
          <RadioGroup
            question="O cliente final poderá acessar o dashboard?"
            options={["Sim", "Não"]}
            value={answers['q9_cliente_dashboard']}
            onChange={(v) => handleAnswer('q9_cliente_dashboard', v)}
          />
        </Card>

        <Card title="10. Funcionalidades Extras" description="Crítica para evitar escopo invisível">
          <TextArea
            question="Existe alguma funcionalidade obrigatória que não foi citada?"
            placeholder="Descreva aqui qualquer outro requisito fundamental..."
            value={answers['q10_extras']}
            onChange={(v) => handleAnswer('q10_extras', v)}
          />
        </Card>

        <div className="flex justify-end mt-8 mb-16">
          <button
            type="submit"
            disabled={isSubmitting}
            className="bg-gray-900 hover:bg-gray-800 text-white font-semibold py-4 px-10 rounded-xl shadow-lg transition-all transform hover:-translate-y-1 flex items-center justify-center min-w-[200px]"
          >
            {isSubmitting ? 'Enviando...' : 'Enviar Respostas'}
          </button>
        </div>
      </form>
    </div>
  );

  const renderSuccess = () => (
    <div className="min-h-[70vh] flex flex-col items-center justify-center p-4 animate-in fade-in zoom-in duration-500">
      <div className="bg-white p-10 rounded-2xl shadow-xl text-center max-w-md w-full border border-gray-100">
        <CheckCircle className="w-20 h-20 text-green-500 mx-auto mb-6" />
        <h2 className="text-3xl font-bold text-gray-900 mb-4">Sucesso!</h2>
        <p className="text-gray-600 mb-8">
          Suas respostas foram registradas com sucesso. Obrigado pelas informações.
        </p>
        <button
          onClick={() => {
            setAnswers({});
            setView('survey');
          }}
          className="w-full bg-gray-900 hover:bg-gray-800 text-white font-medium py-3 px-6 rounded-lg transition-colors"
        >
          Preencher Novamente
        </button>
      </div>
    </div>
  );

  const renderAdminLogin = () => (
    <div className="min-h-[70vh] flex flex-col items-center justify-center p-4 animate-in fade-in duration-300">
      <div className="bg-white p-8 md:p-10 rounded-2xl shadow-xl max-w-md w-full border border-gray-100">
        <div className="flex justify-center mb-6">
          <div className="bg-gray-100 p-4 rounded-full">
            <Lock className="w-8 h-8 text-gray-900" />
          </div>
        </div>
        <h2 className="text-2xl font-bold text-gray-900 text-center mb-2">Área Restrita</h2>
        <p className="text-gray-500 text-center mb-8">Digite a senha para acessar as respostas.</p>

        <form onSubmit={handleAdminLogin}>
          <div className="mb-6">
            <input
              type="password"
              placeholder="Senha de acesso"
              value={adminPassword}
              onChange={(e) => setAdminPassword(e.target.value)}
              className="w-full px-4 py-3 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent"
              autoFocus
            />
            {adminError && <p className="text-red-500 text-sm mt-2">{adminError}</p>}
          </div>

          <button
            type="submit"
            className="w-full bg-gray-900 hover:bg-gray-800 text-white font-semibold py-3 px-6 rounded-lg transition-colors flex items-center justify-center gap-2"
          >
            Acessar Dashboard <ChevronRight size={18} />
          </button>

          <button
            type="button"
            onClick={() => setView('survey')}
            className="w-full mt-4 text-gray-500 hover:text-gray-800 font-medium py-3 px-6 transition-colors"
          >
            Voltar para o formulário
          </button>
        </form>
      </div>
    </div>
  );

  const renderAdminDashboard = () => {
    if (selectedResponse) {
      // Detalhe da resposta
      return (
        <div className="max-w-4xl mx-auto py-10 px-4 animate-in slide-in-from-right duration-300">
          <button
            onClick={() => setSelectedResponse(null)}
            className="flex items-center gap-2 text-gray-600 hover:text-gray-900 mb-6 font-medium transition-colors"
          >
            <ArrowLeft size={18} /> Voltar para lista
          </button>

          <div className="bg-white rounded-xl shadow-md border border-gray-200 overflow-hidden">
            <div className="bg-gray-50 px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-bold text-gray-900">
                Resposta #{selectedResponse.id.slice(-6).toUpperCase()}
              </h3>
              <p className="text-sm text-gray-500">
                Enviada em: {selectedResponse.timestamp?.toDate().toLocaleString() || 'Data desconhecida'}
              </p>
            </div>

            <div className="p-6">
              <div className="grid gap-6">
                {Object.entries(selectedResponse.answers || {}).sort().map(([key, value]) => (
                  <div key={key} className="border-b border-gray-100 pb-4 last:border-0 last:pb-0">
                    <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider block mb-1">
                      {key.replace(/_/g, ' ').replace('q', 'Questão ')}
                    </span>
                    <span className="text-gray-900 font-medium">
                      {Array.isArray(value) ? value.join(', ') : (value || '-')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      );
    }

    // Lista de respostas
    return (
      <div className="max-w-5xl mx-auto py-10 px-4 animate-in fade-in duration-300">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 mb-2">Dashboard de Respostas</h1>
            <p className="text-gray-600">
              Visualização de todos os formulários submetidos.
            </p>
          </div>
          <div className="bg-gray-100 px-4 py-2 rounded-lg text-gray-800 font-semibold shadow-inner">
            {responses.length} {responses.length === 1 ? 'Resposta' : 'Respostas'}
          </div>
        </div>

        {responses.length === 0 ? (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-16 text-center">
            <FileText className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <h3 className="text-xl font-medium text-gray-700 mb-2">Nenhuma resposta ainda</h3>
            <p className="text-gray-500">Compartilhe o formulário para começar a coletar dados.</p>
          </div>
        ) : (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className="py-4 px-6 font-semibold text-gray-600 text-sm uppercase tracking-wider">ID</th>
                    <th className="py-4 px-6 font-semibold text-gray-600 text-sm uppercase tracking-wider">Data do Envio</th>
                    <th className="py-4 px-6 font-semibold text-gray-600 text-sm uppercase tracking-wider">Métricas Chave</th>
                    <th className="py-4 px-6 font-semibold text-gray-600 text-sm uppercase tracking-wider text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {responses.map((res) => (
                    <tr key={res.id} className="hover:bg-gray-50 transition-colors">
                      <td className="py-4 px-6 text-gray-900 font-medium">
                        #{res.id.slice(-6).toUpperCase()}
                      </td>
                      <td className="py-4 px-6 text-gray-600">
                        {res.timestamp?.toDate().toLocaleString() || 'Processando...'}
                      </td>
                      <td className="py-4 px-6 text-gray-600 text-sm">
                        <div className="flex gap-2 flex-wrap">
                          {res.answers.q1_metodo && (
                            <span className="bg-blue-50 text-blue-700 px-2 py-1 rounded text-xs border border-blue-100">
                              {res.answers.q1_metodo}
                            </span>
                          )}
                          {res.answers.q7_clientes_ativos && (
                            <span className="bg-green-50 text-green-700 px-2 py-1 rounded text-xs border border-green-100">
                              {res.answers.q7_clientes_ativos} Clientes
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-4 px-6 text-right">
                        <button
                          onClick={() => setSelectedResponse(res)}
                          className="text-gray-900 font-medium hover:underline text-sm"
                        >
                          Ver Detalhes
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gray-100 font-sans selection:bg-gray-900 selection:text-white pb-10">
      {renderHeader()}

      <main>
        {view === 'survey' && renderSurvey()}
        {view === 'success' && renderSuccess()}
        {view === 'adminLogin' && renderAdminLogin()}
        {view === 'adminDashboard' && renderAdminDashboard()}
      </main>
    </div>
  );
}