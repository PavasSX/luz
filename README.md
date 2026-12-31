# Luz

App para Windows que controla uma lâmpada Tuya (protocolo 3.3) pela rede local: brilho, tom de branco, cor, cenas e atalhos globais de teclado. Feito com Electron, React e Vite.

![Luz no modo branco, com a luminária acesa em 80%](docs/luz-branco.png)

![Luz no modo cor, com a cena em roxo](docs/luz-cor.png)

## Obter a chave da lâmpada

A lâmpada precisa estar pareada no app Smart Life ou Tuya Smart.

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.\ObterChave.bat
```

Digite o código do usuário (no app: Eu > engrenagem > Conta e segurança) e leia o QR code com o próprio app. Isso cria o `devices.json`, que contém a chave da lâmpada. **Não publique esse arquivo.**

## Rodar e gerar o exe

```powershell
cd app
npm install
npm start        # abre o app
npm run exe      # gera ..\programa\Luz.exe
```

O PC precisa estar na mesma rede que a lâmpada. Se ela não responder no IP salvo, o app a procura na rede e guarda o IP novo; também dá para informá-lo nos Ajustes.
