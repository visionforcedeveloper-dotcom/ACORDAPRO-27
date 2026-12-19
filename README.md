# 🐓 AcordaPro

**AcordaPro** é um aplicativo de alarme inteligente desenvolvido com React Native e Expo SDK 54. Ele vai muito além de um alarme comum — com missões desafiadoras, sons poderosos e vibração forte para garantir que você acorde de verdade na primeira tentativa.

---

## 📱 Funcionalidades

- ⏰ **Alarme inteligente** com horários personalizados
- 🎯 **Missões de despertar** — matemática, memória, agitar o celular, digitação, flexões, agachamentos, foto e mais
- 🔊 **Sons poderosos** com mais de 20 opções de alarme
- 📳 **Vibração forte** para acordar mesmo no silencioso
- 🌤️ **Clima em tempo real** da sua cidade
- 🏆 **Sistema de conquistas e badges**
- 🌍 **Suporte a múltiplos idiomas** (i18n)
- 🌙 **Tema escuro** nativo
- 🔔 **Notificações locais** com suporte a alarmes exatos no Android
- 🍎 **Suporte a iOS e Android**

---

## 🛠️ Tecnologias

| Tecnologia | Versão |
|---|---|
| React Native | 0.81.5 |
| Expo SDK | 54 |
| TypeScript | 5.9 |
| Zustand | 5.x |
| Supabase | 2.x |
| React Navigation | 7.x |
| Expo AV | 16.x |
| Expo Notifications | 0.32 |
| i18next | 26.x |

---

## 🚀 Como rodar localmente

### Pré-requisitos

- Node.js 18+
- npm ou yarn
- Expo Go instalado no celular (Android ou iOS)
- PC e celular na mesma rede Wi-Fi

### Instalação

```bash
# Clone o repositório
git clone https://github.com/visionforcedeveloper-dotcom/ACORDAPRO-27.git

# Entre na pasta
cd ACORDAPRO-27

# Instale as dependências
npm install
```

### Configurar variáveis de ambiente

Crie um arquivo `.env` na raiz com:

```env
EXPO_PUBLIC_SUPABASE_URL=sua_url_aqui
EXPO_PUBLIC_SUPABASE_ANON_KEY=sua_chave_aqui
EXPO_PUBLIC_OPENAI_KEY=sua_chave_aqui
```

### Iniciar o Metro

```bash
npx expo start --clear --host lan
```

Escaneie o QR code com o Expo Go no celular.

---

## 🏗️ Build de produção (EAS)

```bash
# iOS
eas build --platform ios --profile production --auto-submit

# Android
eas build --platform android --profile production
```

---

## 📁 Estrutura do projeto

```
ACORDAPRO-27/
├── app/
│   ├── onboarding/        # Telas de onboarding
│   └── (tabs)/            # Telas principais (alarmes, missões, perfil)
├── src/
│   ├── components/        # Componentes reutilizáveis
│   ├── navigation/        # Navegação principal
│   ├── services/          # Serviços (alarme, som, analytics)
│   ├── store/             # Estado global (Zustand)
│   ├── theme/             # Cores e fontes
│   └── i18n/              # Traduções
├── assets/
│   ├── acordapro-assets-png/  # Mascotes e ícones
│   ├── icones_recortados_png/ # Ícones de missões
│   └── sons/              # Sons de alarme
├── plugins/               # Plugins nativos customizados
└── modules/               # Módulos nativos (iOS/Android)
```

---

## 🐓 Mascote

O mascote do AcordaPro é um galo musculoso usando camiseta azul com um relógio — representando força, disciplina e pontualidade.

---

## 📄 Licença

Todos os direitos reservados © 2026 AcordaPro
