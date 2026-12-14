# BUBA

## Instalação

1. Publique todos os arquivos deste pacote juntos em um endereço HTTPS. `index.html` é a página de entrada.
2. No iPhone/iPad, abra o endereço no Safari e use **Compartilhar → Adicionar à Tela de Início**. O manifesto, o ícone Apple e o ícone de aba do Safari já estão incluídos.
3. Ícones e logo: `apple-touch-icon.png`, `favicon-96x96.png`, `icon-192.png`, `icon-512.png` e `buba-logo-transparente-500w.png` precisam ficar junto do `index.html`.
4. O service worker verifica a versão publicada ao abrir o app e mantém a última versão carregada disponível offline. A foto de perfil também é armazenada no cache para uso offline após o primeiro acesso.

O service worker e a instalação como app dependem de HTTPS (ou de `localhost` para desenvolvimento). Abrir o HTML diretamente como `file://` serve para conferir a interface, mas não ativa o service worker.

## Foto do perfil

`feliphe-profile.jpg` é a foto pública padrão do login. Ela e `site-config.js` precisam ficar junto do `index.html` no mesmo endereço para que todos os aparelhos carreguem a mesma imagem. Para trocar a imagem compartilhada, substitua esse arquivo mantendo o nome, ou altere `photoUrl` em `site-config.js` para outra URL HTTPS pública. O campo da tela de entrada salva uma substituição apenas no navegador atual.

## Acesso e dados

A tela pede o PIN uma vez por dia no mesmo navegador. O PIN em texto não está no HTML, mas este pacote é estático: a verificação acontece no navegador e o hash do PIN pode ser descoberto por tentativa, especialmente por ter seis dígitos. A tela é uma barreira simples de acesso, não uma autenticação adequada para dados confidenciais. Os dados ficam no `localStorage` de cada navegador e não são criptografados nem sincronizados entre aparelhos. Para proteção real e dados compartilhados, publique uma API com autenticação no servidor e armazenamento protegido.

No rodapé, **Backups** reúne a planilha Excel compatível com abas **Jogadores**, **Clubes** e **Ofertas**, e a cópia JSON completa. Faça backups antes de trocar de navegador ou publicar em outro domínio, pois o armazenamento local não acompanha a mudança.

## Perfil

A bolinha com a foto, no topo de cada tela, abre o perfil com os totais e o botão **Sair**. As negociações são registradas pelo painel de cada clube (**Registrar negociação**) e ficam guardadas junto com os demais dados do navegador e nos backups. A data de criação da conta vem de `accountCreated` em `site-config.js`.

## Servidor (dados iguais em todos os aparelhos)

Sem configuração, os dados ficam só no navegador de cada aparelho. Para sincronizar, use o Firebase gratuito:

1. Em console.firebase.google.com, crie um projeto (pode desativar o Google Analytics).
2. **Build > Realtime Database > Create Database** (modo bloqueado). Na aba **Rules**, cole `{"rules":{".read":"auth != null",".write":"auth != null"}}` e publique.
3. **Build > Authentication > Get started > Sign-in method > Email/Password**: ative.
4. Na aba **Users**, clique em **Add user**: use um e-mail qualquer (ex.: `feliphe@buba.app`) e **a mesma senha** que você digita no site.
5. Em **Project settings > General**, copie a **Web API Key**. Na página do Realtime Database, copie o endereço (`https://...firebaseio.com`).
6. Preencha `apiKey`, `databaseURL` e `email` em `site-config.js` e publique o arquivo.

Ao entrar com a senha, o site também entra no servidor com ela. Se você trocar a senha do site, troque a do usuário no Firebase.

## Resultados de futebol (barra inferior)

A barra mostra os jogos da semana atual (segunda a domingo) do Brasileirão Série A, Paulista, Carioca, Copa do Brasil, Libertadores e Sul-Americana, com atualização a cada 60 segundos. Nas competições continentais (Libertadores e Sul-Americana) só aparecem jogos com time brasileiro. Ela usa a API-Football por meio de um Worker da Cloudflare, que guarda a chave: a chave nunca fica no site. Sem o Worker configurado, a barra fica escondida e o resto do site funciona normalmente.

1. Em dash.cloudflare.com, abra **Workers & Pages > Create > Create Worker**, dê o nome `buba-resultados` e clique em **Deploy**. Depois clique em **Edit code**, apague o exemplo, cole o conteúdo de `api-football-worker.js` e clique em **Deploy**.
2. Em **Settings > Variables and Secrets**, adicione `API_FOOTBALL_KEY` (tipo **Secret**, com a chave da API-Football) e `ALLOWED_ORIGIN` (tipo texto, com o endereço do site, por exemplo `https://memoriasdojoao.github.io`).
3. Copie o endereço do Worker (`https://buba-resultados.SEU-USUARIO.workers.dev`) e cole em `ticker.endpoint` no `site-config.js`.

O Worker acompanha Série A (71), Copa do Brasil (73), Sul-Americana (11) e Libertadores (13) por padrão. Paulista e Carioca são descobertos sozinhos pela API na temporada atual; para fixar outros campeonatos, defina a variável `LEAGUES` com os ids separados por vírgula (ex.: `71,73,11,13,475`).

Para controlar o consumo de requisições, o Worker só consulta a API quando precisa: a cada 60 segundos para ligas com jogo ao vivo ou prestes a começar, e a cada 2 horas nos demais casos (`HOT_SECONDS` e `IDLE_SECONDS`). Muitos aparelhos abertos ao mesmo tempo não aumentam o consumo, porque dividem a mesma resposta. O plano gratuito da API-Football tem 100 requisições por dia e pode não incluir a temporada atual; nesse caso a barra avisa que os dados estão indisponíveis, sem inventar resultados.
