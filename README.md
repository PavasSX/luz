# Luz

App para Windows que controla uma lâmpada inteligente Tuya pela rede local: brilho, tom de branco, cor, cenas e atalhos globais de teclado. Feito com Electron, React e Vite.

![Luz no modo branco, com a luminária acesa em 80%](docs/luz-branco.png)

![Luz no modo cor, com a cena em roxo](docs/luz-cor.png)

## Como surgiu

A ideia era simples: apagar a luz pelo PC quando o celular estivesse descarregado.

Tudo começou com uma captura de 4 segundos no Wireshark. Entre 156 pacotes, havia um broadcast UDP na porta 6667: a lâmpada anunciando a própria presença na rede. Decifrado com a chave pública de descoberta da Tuya, ele revelou o IP, o ID do aparelho e a versão do protocolo (3.3).

Isso mostrou que dava para falar com ela direto pela rede local. Faltava a chave que criptografa os comandos, que é única de cada aparelho e não aparece na captura. Ela é obtida com login na própria conta do Smart Life.

## Recursos

- Brilho, tom de branco e cor
- Cenas prontas: Ler, Relaxar, Cinema e Dormir
- Atalhos globais configuráveis, inclusive com uma tecla só do numpad
- Ícone na bandeja, para os atalhos funcionarem com a janela fechada
- Busca automática da lâmpada quando o roteador muda o IP dela

## Como funciona

1. O app abre uma conexão TCP com a lâmpada na porta 6668.
2. Cada comando é um JSON criptografado com AES-128-ECB, dentro de um quadro com cabeçalho e CRC32.
3. A lâmpada responde com o estado atual, e a interface acompanha.

Se ela não responder no IP salvo, o app procura na rede aparelhos com a porta 6668 aberta e só aceita o que responder com a chave certa.

| Arquivo | Função |
|---|---|
| [`lamp.cjs`](app/electron/lamp.cjs) | Protocolo Tuya 3.3: criptografia, quadros e conexão |
| [`discover.cjs`](app/electron/discover.cjs) | Busca da lâmpada na rede |
| [`state.cjs`](app/electron/state.cjs) | Tradução entre os campos da lâmpada e a interface |
| [`main.cjs`](app/electron/main.cjs) | Janela, bandeja e atalhos globais |
| [`src/`](app/src) | Interface em React |

## Instalação

Você precisa de:

- Windows 10 ou 11
- [Node.js](https://nodejs.org) 22.12 ou mais novo
- [Python 3](https://www.python.org), usado só para obter a chave
- Uma lâmpada Tuya com protocolo 3.3, pareada no Smart Life ou no Tuya Smart
- O PC na mesma rede que a lâmpada

### 1. Baixar o projeto

```powershell
git clone https://github.com/PavasSX/luz.git
cd luz
```

### 2. Obter a chave da lâmpada

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.\ObterChave.bat
```

Digite o código do usuário (no app: Eu > engrenagem > Conta e segurança) e leia o QR code com o próprio app. Isso cria o `devices.json`, que contém a chave da lâmpada. **Não publique esse arquivo.**

O Luz controla uma lâmpada só: a primeira do `devices.json`. Se a sua conta tiver outros aparelhos, deixe apenas ela no arquivo.

### 3. Abrir o app

```powershell
cd app
npm install
npm start        # abre o app
npm run exe      # gera ..\programa\Luz.exe
```

Na primeira vez, o app procura a lâmpada na rede. Também dá para informar o IP nos Ajustes.

## Licença

[MIT](LICENSE). Projeto pessoal, sem vínculo com a Tuya.
