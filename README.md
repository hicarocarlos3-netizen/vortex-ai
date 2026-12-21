# 🌀 VØRTEX AI — Bot Avançado para Discord

Bot completo de **Inteligência Artificial, Diversão (Slash + Prefixo `V`), Tickets Inteligentes, Comunidade, Economia, Moderação/AutoMod, Integrações Externas e Controle Exclusivo do Dono**, construído com **JavaScript (ESM), Node.js 22, Discord.js v14 e PostgreSQL** (com fallback automático em SQLite local via `node:sqlite`/`better-sqlite3`).

---

## ✨ Funcionalidades Reais e Integradas

1. **Inteligência Artificial Multi-Provedor**
   - Integrações oficiais com **OpenAI**, **Google Gemini**, **Anthropic Claude**, **Groq** e qualquer endpoint **OpenAI-compatible** (Ollama, OpenRouter, Together, LM Studio).
   - Fallback automático entre provedores configurados.
   - Reconhecimento de **imagens** (visão multimodal) e **arquivos de texto/código**.
   - **Memória contextual persistida no banco** com resumo automático de conversas antigas e proteção anti-repetição.
   - Reconhecimento automático de idioma (responde no idioma do usuário).
   - **7 personalidades configuráveis** (`padrao`, `amigavel`, `engracado`, `tecnico`, `professor`, `gamer`, `sarcastico`) + prompt customizado por servidor.
   - Regra rigorosa anti-alucinação: nunca inventa dados quando não sabe.

2. **Sistema de Diversão (21 Slash + 21 Prefixo `V` sem barra)**
   - Todos os 21 comandos possuem versão Slash (`/comando`) e versão `V` (`vcomando`) reutilizando **exatamente a mesma função** (`FunEngine.execute`):
     - `/beijar` / `vbeijar`
     - `/abracar` / `vabracar`
     - `/tapa` / `vtapa`
     - `/carinho` / `vcarinho`
     - `/cafune` / `vcafune`
     - `/dancar` / `vdancar`
     - `/ship` / `vship`
     - `/casal` / `vcasal`
     - `/amizade` / `vamizade`
     - `/comemorar` / `vcomemorar`
     - `/cumprimentar` / `vcumprimentar`
     - `/meme` / `vmeme`
     - `/piada` / `vpiada`
     - `/sorte` / `vsorte`
     - `/roleta` / `vroleta`
     - `/verdade` / `vverdade`
     - `/desafio` / `vdesafio`
     - `/quiz` / `vquiz`
     - `/8ball` / `v8ball`
     - `/rank` / `vrank`
     - `/personalidade` / `vpersonalidade`
   - Comandos sociais `V` exigem menção (`vabracar @usuario`) ou resposta à mensagem de outro usuário e identificam automaticamente o autor.
   - Busca GIFs reais via **Tenor**, **Giphy**, **nekos.best** e **otakugifs** (e memes via **meme-api** com fallback textual).

3. **Sistema de Tickets com IA e Segurança Financeira**
   - Painel interativo (`/ticket painel`) com seleção de categorias e criação de canal privado.
   - IA responde automaticamente usando a **FAQ configurável** do servidor.
   - Classificação automática de assunto e prioridade.
   - Botões e comandos para **Assumir**, **Resumir**, **Chamar Staff** (pausa a IA) e **Fechar** (gera transcrição `.txt` e envia nos logs).
   - **Guardrail financeiro obrigatório**: detecta termos de pagamento/PIX/comprovante/reembolso e **nunca aprova decisões financeiras sozinho**, marcando automaticamente para revisão humana.

4. **Integração com Outros Bots e APIs Externas**
   - Lê mensagens e **embeds** de outros bots permitidos (com proteção anti-loop).
   - **Transparência Discord**: nunca finge executar comandos Slash de outros bots (a API do Discord não permite).
   - Ferramentas reais integradas: **Pesquisa Web** (Tavily / Brave / Serper / Wikipedia + DuckDuckGo), **Clima** (Open-Meteo) e **GitHub API**.

5. **Comunidade, XP, Economia, Enquetes e Jogos**
   - XP por mensagem (com cooldown anti-farm), curva de níveis, **conquistas automáticas**, ranking (`/ranking`), perfil (`/perfil`), reputação (`/rep` 24h), moedas virtuais (`/saldo`, `/diario`, `/pagar`, `/loja`, `/comprar`).
   - Enquetes persistidas no banco (`/enquete`) com barras de progresso em tempo real.
   - Quizzes (`/quiz`) e jogos (`/jogo ppt`, `/jogo adivinhar`).

6. **Moderação e Segurança (AutoMod)**
   - Detecta **spam/flood**, mensagens duplicadas, **golpes/phishing** (fake Nitro, domínios suspeitos, golpes de PIX/cripto), convites, menções em massa, caps lock e palavras proibidas.
   - Respeita hierarquia de cargos e permissões do Discord.
   - Sistema de avisos e casos numerados (`/mod`) com logs completos.

7. **Painel Interativo (`/painel`)**
   - Botões e menus nativos no Discord para gerenciar: Resumo/Estatísticas, IA & Memória, Personalidades, Canais, Segurança/AutoMod e Permissões/Cargos.

8. **Controle Exclusivo do Dono (`/dono`)**
   - Verificação automática do **dono da aplicação** via `client.application.fetch()` (individual ou Team) + `OWNER_IDS`.
   - Permite gerenciar configurações globais, provedor/modelo/temperatura da IA, chaves de API externas criptografadas com **AES-256-GCM**, manutenção, blacklist, presença, reiniciar e desligar.

---

## 🚀 Instalação Rápida

### 1. Requisitos
- **Node.js 20.11+** (recomendado **Node.js 22+**)
- **PostgreSQL 14+** (ou deixe `DB_CLIENT=sqlite` para testes locais rápidos)
- Uma aplicação criada no [Discord Developer Portal](https://discord.com/developers/applications)

### 2. Configurar Bot no Discord Developer Portal
1. Em **Bot**:
   - Ative **SERVER MEMBERS INTENT** e **MESSAGE CONTENT INTENT** (obrigatórios para boas-vindas, comandos `V` e IA).
   - Copie o **Token** (`DISCORD_TOKEN`).
2. Em **General Information**:
   - Copie o **Application ID** (`DISCORD_CLIENT_ID`).
3. Em **OAuth2 → URL Generator**:
   - Marque os scopes: `bot` e `applications.commands`.
   - Permissões recomendadas: `Administrator` (ou manualmente: Send Messages, Read Message History, Embed Links, Attach Files, Manage Messages, Manage Channels, Moderate Members, Kick Members, Ban Members).

### 3. Configurar Ambiente
```bash
npm install
cp .env.example .env
```
Edite o `.env` e preencha no mínimo:
- `DISCORD_TOKEN`
- `DISCORD_CLIENT_ID`
- Pelo menos uma chave de IA: `OPENAI_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY` ou `ANTHROPIC_API_KEY`
- `DATABASE_URL` (se usar PostgreSQL) ou `DB_CLIENT=sqlite`
- `ENCRYPTION_KEY` (gere com `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)

### 4. Registrar Comandos Slash e Iniciar
```bash
# Registrar comandos globalmente
npm run deploy

# Ou instantaneamente em um servidor de teste (defina DISCORD_GUILD_ID no .env)
npm run deploy:guild

# Iniciar o bot
npm start
```

---

## ☁️ Hospedagem 24 Horas

### Opção A: Docker Compose (Bot + PostgreSQL incluídos)
```bash
cp .env.example .env
# Preencha o .env
docker compose up -d --build
```

### Opção B: PM2 (VPS Linux / Ubuntu)
```bash
npm install -g pm2
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
```

### Monitoramento (Health Check)
O bot expõe automaticamente:
- `GET http://localhost:3000/health` (status Discord + banco de dados + uptime)
- `GET http://localhost:3000/metrics` (protegido por `METRICS_TOKEN` se configurado)

---

## 🧪 Testes Automatizados & Verificação
```bash
npm run check   # Valida sintaxe de todos os arquivos JS
npm test        # Executa toda a suíte de testes automatizados (node --test)
```

---

## 📁 Estrutura do Projeto
```text
src/
├── index.js                # Entrada principal, reconexão e graceful shutdown
├── deploy-commands.js      # Registro dos comandos Slash
├── config/                 # Env (Zod), constantes e criptografia AES-256-GCM
├── utils/                  # Logger, erros, permissões, splitter, rate limit, embeds, health HTTP
├── database/               # PostgreSQL/SQLite + schema + 8 repositórios persistentes
├── ai/                     # Provedores oficiais, orquestrador, prompts, anexos e memória
├── integrations/           # Pesquisa web, GIFs/memes, clima/GitHub, bot interop, gerenciador
├── systems/                # fun, tickets, moderation, community, panel, owner
├── commands/               # Todos os 46 comandos Slash (incl. 21 diversão + V)
└── events/                 # ready, interactionCreate, messageCreate, audit
tests/                      # Suíte completa de testes unitários e de integração
```
