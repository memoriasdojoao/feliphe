# Feliphe Pasetto’s Scouting Hub

## Instalação

1. Publique todos os arquivos deste pacote juntos em um endereço HTTPS. `index.html` é a página de entrada.
2. No iPhone/iPad, abra o endereço no Safari e use **Compartilhar → Adicionar à Tela de Início**. O manifesto, o ícone Apple e o ícone de aba do Safari já estão incluídos.
3. O service worker verifica a versão publicada ao abrir o app e mantém a última versão carregada disponível offline. A primeira abertura precisa de conexão.

O service worker e a instalação como app dependem de HTTPS (ou de `localhost` para desenvolvimento). Abrir o HTML diretamente como `file://` serve para conferir a interface, mas não ativa o service worker.

## Foto do perfil

Edite `site-config.js` e coloque a URL HTTPS pública da foto em `photoUrl`. Assim a mesma configuração é servida a todos os aparelhos. O campo “Usar foto por link” na tela de entrada salva a escolha apenas no navegador atual.

## Acesso e dados

A tela pede o PIN uma vez por dia no mesmo navegador. O PIN em texto não está no HTML, mas este pacote é estático: a verificação acontece no navegador e o hash do PIN pode ser descoberto por tentativa, especialmente por ter seis dígitos. A tela é uma barreira simples de acesso, não uma autenticação adequada para dados confidenciais. Os dados ficam no `localStorage` de cada navegador e não são criptografados nem sincronizados entre aparelhos. Para proteção real e dados compartilhados, publique uma API com autenticação no servidor e armazenamento protegido.

Use **Planilha de backup** para baixar um arquivo Excel compatível com abas **Jogadores**, **Clubes** e **Ofertas**, ou **Backup JSON** para salvar uma cópia completa dos dados. Faça backups antes de trocar de navegador ou publicar em outro domínio, pois o armazenamento local não acompanha a mudança.
