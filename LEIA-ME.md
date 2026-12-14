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
