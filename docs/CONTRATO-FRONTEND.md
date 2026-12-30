# Contrato Frontend ↔ Backend Vozzera

Contrato que o front assume sobre o backend Go. Versão atualizada a partir do código real em `src/lib/vozzera/` (o plano original do projeto está desatualizado). Backend: `https://github.com/Luzin7/vozzera`.

## Regras globais

- Todo `fetch` com `credentials: "include"` (sessão por cookie HttpOnly).
- Erros HTTP são `text/plain` — ler com `res.text()`, **nunca** `res.json()`.
- Identidade nunca é enviada pelo front; vem do servidor nas respostas.
- A identidade e a permissão atuais vêm de `GET /api/me`; o `username` no `localStorage` serve apenas para exibição e não é credencial.
- `POST /api/logout` encerra a sessão no servidor (204). Best-effort: o front limpa o estado local mesmo se a rota falhar.
- **Sessão morreu** = qualquer `401` em rota autenticada ou o servidor fechar o WebSocket com `code 4001` (revogação). Qualquer outro fechamento passa por `GET /api/me` antes de reconectar: `401` desloga, o resto reconecta com backoff — sem retry infinito com sessão morta.
- **Servidor indisponível ≠ deslogado**: se o carregamento da sessão falha por outro motivo que não `401`, o front mostra "Não consegui falar com o servidor." com "Tentar de novo", e não a tela de login.
- Base da API: `VITE_API_URL` (default `http://localhost:8080`). Em produção o front (`vozzera.vercel.app`) e a API (`https://vozzera.onrender.com`, definida em `VITE_API_URL` no build; trocar exige redeploy) estão em sites diferentes. WebSocket deriva da mesma base.

## REST

### `POST /api/login`

```jsonc
// request
{ "username": "string", "password": "string" }
// response 200
{ "message": "string", "id": "string", "username": "string" }
```

- `username` aceita **usuário ou email** (até 254 caracteres).
- `401` → credenciais inválidas.

### `POST /api/register`

```jsonc
// request
{ "username": "string", "password": "string", "email": "string", "invite_code": "string" }
// response 201
{ "message": "string", "id": "string" }
```

- `400` → payload ou email inválido.
- `403` → invite code inválido.
- `409` → username já em uso.
- Não loga: o front sempre faz `login` em seguida.

### `POST /api/forgot-password`

```jsonc
// request
{ "email": "string" }
// response 200
{ "message": "string" }
```

- Sem autenticação. Resposta é **sempre 200** quando o email é válido, cadastrado ou não — não vaza quais contas existem. `400` apenas para email inválido.
- Front: o link "Esqueci minha senha?" na tela de login abre o formulário de email; no sucesso exibe sempre a mensagem genérica ("se o email existir, você receberá um link"), nunca confirma a existência da conta.

### `POST /api/reset-password`

```jsonc
// request
{ "token": "string", "password": "string" }
// response 200
{ "message": "string" }
```

- Sem autenticação. Token é de uso único e expira após `PASSWORD_RESET_TTL`; redefinir revoga todas as sessões do usuário.
- `400` → token inválido/expirado ou senha fora de 8–72 caracteres.
- Front: rota `/reset?token=...` (link do email) mostra o formulário de nova senha + confirmação; no sucesso volta pro login.

### `GET /api/rooms`

```jsonc
// response 200
[
  {
    "id": "string",
    "name": "string",
    "created_by": "string | null",
    "has_voice": true,
    "staff_only": false,
    "created_at": "string",
    "updated_at": "string" | null,
  },
]
```

- `401` → não autenticado (front mostra a tela de login).
- `?has_voice=true|false` (opcional) filtra pela capacidade de voz. Sem o filtro, retorna todas.
- Salas `staff_only: true` **não aparecem** para usuários comuns; apenas `mod` e `admin` as recebem.
- `has_voice` é capacidade imutável: a sala sempre tem chat de texto e, quando `true`, também permite call de voz. `created_by` é a autoria (nulo se o criador foi removido).

### `GET /api/me`

```jsonc
// response 200
{ "id": "string", "username": "string", "role": "user" | "mod" | "admin", "email": "string", "display_name": "string", "bio": "string", "status_text": "string", "avatar_url": "string" }
```

- `role` controla as ações administrativas da UI; apenas `mod` e `admin` podem criar, editar ou apagar salas.
- `email` termina em `@legacy.local` quando a conta é legada e ainda não tem email real — o front bloqueia o app até cadastrar um (tela pós-login).
- Nome de exibição vazio usa o nome de usuário. A foto vazia usa as iniciais.

### Perfil e avatar

- `PATCH /api/me` aceita `display_name` (até 32 caracteres), `bio` (até 160) e `status_text` (até 60); campos omitidos são preservados. O nome de usuário não pode ser alterado. A atualização de email é feita em uma requisição separada.
- `display_name` igual ao nome de usuário de **outra** conta é rejeitado com `422` e corpo `text/plain` `Esse nome pertence a outra pessoa. Escolha outro.`; o código estável vem no header `X-Error-Code: display_name_taken` (exposto via CORS). A comparação ignora maiúsculas, acentos e espaços nas pontas (`Ána` colide com o usuário `ana`). Usar o próprio nome de usuário é permitido, e nomes de exibição repetidos entre contas continuam permitidos. A checagem não é atômica com o cadastro: um usuário criado logo depois pode ficar com o mesmo nome.
- Tempo real: depois que `PATCH /api/me` (perfil), `POST /api/me/avatar` e `DELETE /api/me/avatar` gravam com sucesso, o servidor envia `user.profile.updated` no tópico `__presence__` para todos os clientes WebSocket conectados, inclusive o autor. O evento traz o perfil atual completo (`user_id`, `username`, `display_name`, `bio`, `status_text`, `avatar_url`; `bio` vazia quando não definida), não só os campos alterados. Requisição que falha, `PATCH` sem nenhuma alteração de valor e `DELETE` de avatar já vazio não publicam nada. A publicação é best-effort: se falhar, a resposta HTTP continua de sucesso.
- `GET /api/users/<id>/profile` exige sessão e retorna `id`, `username`, `display_name`, `bio`, `status_text` e `avatar_url`, sem email.
- `POST /api/me/avatar` recebe `multipart/form-data`, campo `file`, em PNG, JPEG ou WebP de até 2 MiB; retorna `avatar_url`. O frontend prepara uma imagem quadrada de 256 px. `DELETE /api/me/avatar` remove a foto.
- `GET /api/users/<id>/avatar?v=<versão>` serve publicamente a foto atual com cache imutável. Cada troca gera uma URL diferente; versões antigas podem deixar de existir. Se a leitura da imagem falhar, responde `503` sem cabeçalhos de cache; tente de novo. Limites por cliente: 60 req/min em `/api/me`; 600 req/min somadas em `/api/users/*`; excedido retorna `429` com `Retry-After`.

### `PATCH /api/me`

```jsonc
// request
{ "email": "string" }
// response 200
{ "message": "string", "email": "string" }
```

- Troca o email da conta autenticada. Usado pela tela bloqueante de email legado e pelas configurações.
- `400` → email inválido. `409` → email já em uso por outra conta.

### `POST /api/rooms`

```jsonc
// request
{ "name": "string", "has_voice": false, "staff_only": false }
// response 201
{
  "id": "string",
  "name": "string",
  "created_by": "string | null",
  "has_voice": false,
  "staff_only": false,
  "created_at": "string",
  "updated_at": "string" | null,
}
```

- Requer `role` `mod` ou `admin`; `403` para usuários sem permissão.
- `has_voice` e `staff_only` são opcionais (default `false`). `has_voice` é imutável após a criação; `staff_only` pode ser alterado por `PATCH`.
- Como só `mod`/`admin` criam e a sala nasce sem assinantes, criar `staff_only: true` não dispara revogação de tópico — isso só acontece ao ligar `staff_only` via `PATCH`.

### `PATCH /api/rooms/{id}`

```jsonc
// request
{ "name": "string", "staff_only": true }
// response 200
{
  "id": "string",
  "name": "string",
  "created_by": "string | null",
  "has_voice": false,
  "staff_only": true,
  "created_at": "string",
  "updated_at": "string" | null,
}
```

- Requer `role` `mod` ou `admin`.
- `400` para nome inválido, `403` sem permissão e `404` se a sala não existe.
- `staff_only` é opcional; quando `true`, o servidor derruba as assinaturas WebSocket ativas da sala (inclusive a de quem editou).

### `DELETE /api/rooms/{id}`

Remove uma sala. O front trata qualquer 2xx como sucesso (204 esperado) e limpa a sala do estado local.

- Requer `role` `mod` ou `admin`.
- `403` sem permissão e `404` se a sala não existe.

### `POST /api/voice/token`

```jsonc
// request
{ "room_id": "string" }
// response 200
{ "token": "string", "url": "string", "room_name": "string" }
```

- `token` é o JWT do LiveKit; `url` é o `wss://` do projeto; `room_name` só pra exibir (a sala real é o UUID, já embutido no token).
- `400` quando a sala não tem `has_voice`; `404` quando a sala não existe ou é `staff_only` para um usuário comum (o acesso é decidido pela mesma política de `GET /api/rooms`).

#### Áudio no compartilhamento de tela

O frontend solicita áudio estéreo ao LiveKit sem processamento de voz. A publicação usa bitrate máximo/alvo de 128 kbps, DTX desligado e não recebe Krisp, supressão de ruído, cancelamento de eco nem ganho automático. A captura solicita `restrictOwnAudio` para impedir que a voz remota reproduzida localmente retorne ao participante pelo compartilhamento; navegadores sem suporte podem ignorar essa restrição. O navegador ainda decide se oferece o checkbox de áudio e qual fonte pode ser capturada pelo `getDisplayMedia`.

| Ambiente           | Aba                | Janela             | Tela inteira       | Validação          |
| ------------------ | ------------------ | ------------------ | ------------------ | ------------------ |
| Chrome no Windows  | Áudio com opt-in   | Áudio com opt-in   | Áudio com opt-in   | Manual, confirmado |
| Edge no Windows    | Áudio com opt-in   | Áudio com opt-in   | Áudio com opt-in   | Manual, confirmado |
| ChromeOS           | Áudio esperado     | Sem áudio esperado | Áudio esperado     | Pendente           |
| Chrome macOS/Linux | Áudio esperado     | Sem áudio esperado | Sem áudio esperado | Pendente           |
| Firefox            | Sem áudio esperado | Sem áudio esperado | Sem áudio esperado | Pendente           |

- O receptor anexa e reproduz qualquer trilha `Track.Kind.Audio`, incluindo `Track.Source.ScreenShareAudio`.
- O microfone usa um perfil separado, mono, com bitrate máximo/alvo de 70 kbps e processamento de voz.
- A UI não adiciona orientação própria por plataforma. O seletor nativo informa se o áudio está disponível e mantém a decisão com o usuário.
- Parar o compartilhamento pelo LiveKit encerra as trilhas de vídeo e áudio da tela.
- A validação no Windows foi feita com outro participante recebendo o áudio nas três superfícies.

### `GET /api/rooms/{id}/messages?limit=50`

```jsonc
// response 200 — atenção: NÃO tem room_id
[
  {
    "id": "string",
    "content": "string",
    "created_at": "string",
    "user_id": "string",
    "username": "string",
    "reply_to": { "id": "uuid", "username": "string", "content": "string" } | null,
    "reactions": [
      { "emoji": "string", "count": 2, "user_ids": ["string"] },
    ],
  },
]
```

`reply_to` é `null` quando a mensagem não responde a outra; quando presente, é o retrato da mensagem original no momento em que a resposta foi criada.

- `reactions` é sempre um array, nunca `null`; sem reações, `[]`.
- A ordem dos emojis é a da primeira reação de cada um (`created_at`), não a ordem de chegada na resposta.

### `POST /api/rooms/{room_id}/messages/{message_id}/reactions`

```jsonc
// request
{ "emoji": "string" }
// response 200
{ "emoji": "string", "count": 2, "user_ids": ["string"] }
```

- Adiciona a reação do usuário autenticado ao emoji informado. Idempotente: repetir a mesma reação não duplica nem publica evento; devolve o estado atual.
- `400` para emoji vazio ou com mais de 10 runes.
- `400` quando a mensagem já tem 20 emojis distintos e o emoji é novo. Reenviar um emoji que já existe na mensagem é permitido mesmo com 20 distintos.
- `404` se a mensagem não existe na sala.

### `DELETE /api/rooms/{room_id}/messages/{message_id}/reactions`

```jsonc
// request
{ "emoji": "string" }
// response 200
{ "emoji": "string", "count": 1, "user_ids": ["string"] }
```

- Remove a reação do usuário autenticado. Idempotente: remover uma reação inexistente devolve `200` com o estado atual (`count` pode ser `0` e `user_ids` `[]`).
- `400` para emoji vazio ou com mais de 10 runes; `404` se a mensagem não existe na sala.

### `GET /api/presence`

```jsonc
// response 200
{
  "online": 5,
  "offline": 3,
  "total": 8,
  "online_users": [{ "user_id": "uuid", "username": "string" }],
  "offline_users": [{ "user_id": "uuid", "username": "string" }],
}
```

- `401` → não autenticado.
- `online` é o número de usuários atualmente conectados ao WebSocket; `offline` é a diferença entre `total` e `online`; `total` é o total de contas registradas.
- `online_users` e `offline_users` são listas opcionais (omitempty) de usuários conectados/desconectados.

### `POST /api/uploads`

Requer sessão. Recebe `multipart/form-data` com o campo `file` (PNG, JPEG ou WebP); o arquivo enviado pode ter até 8 MiB e 12 megapixels. Responde `201` com `{ id, content_type, size_bytes, url, url_expires_at }`. Respostas `413`, `415`, `429` e `503` indicam, respectivamente, limite/cota, formato inválido, excesso de requisições e serviço desabilitado. O cliente reencoda antes do envio.

### `DELETE /api/uploads/{id}`

Requer sessão e remove um anexo próprio ainda não vinculado. Responde `204`; anexo inexistente, de outra pessoa ou já vinculado responde `404`.

### `GET /api/attachments/{id}/url`

Requer sessão e acesso à sala da mensagem. Responde `{ url, url_expires_at }`; anexo inexistente ou sem acesso responde `404`. URLs de leitura expiram e devem ser renovadas quando deixarem de carregar.

O histórico das mensagens inclui `attachments`, uma lista dos mesmos objetos de anexo.

### Web Push

#### `GET /api/push/config`

Requer sessão. Responde `{ "enabled": boolean, "public_key": "string" }`. Quando `enabled` for `false`, o frontend não tenta criar assinatura push.

#### `POST /api/push/subscriptions`

Requer sessão. Corpo JSON `{ "endpoint": "string", "p256dh": "string", "auth": "string" }`. Responde `204`.

#### `DELETE /api/push/subscriptions`

Requer sessão. Corpo JSON `{ "endpoint": "string" }`. Responde `204`. O frontend envia essa remoção antes de `POST /api/logout` para que o cookie de sessão ainda esteja válido.

Payload de notificação push enviado ao Service Worker:

```jsonc
{
  "title": "string",
  "body": "string",
  "room_id": "string",
  "tag": "string", // "room:<room_id>" ou "voice:<room_id>"
  "url": "string", // "/?room=<room_id>"
  "kind": "chat" | "voice",
}
```

### Mensagens diretas (DMs 1:1)

- `POST /api/dms`: `{ "peer_user_id": "uuid" }` → `200` `DMConversation` (`{ id, peer, last_message, last_message_at, created_at }`).
- `GET /api/dms`: → `200` `DMConversation[]`.
- `GET /api/dms/{id}/messages?limit=50[&before=<cursor>]`: → `200` `HistoryMessage[]` (inclui `reactions` e `attachments`) + header opcional `X-Next-Before`.
- `PATCH /api/dms/{id}/messages/{content_id}`: `{ "content": "string" }` → `200` `{ id, conversation_id, content, updated_at }`.
- `DELETE /api/dms/{id}/messages/{content_id}`: → `200` `{ id, conversation_id, user_id, content, created_at }`.
- `POST|DELETE /api/dms/{id}/messages/{content_id}/reactions`: `{ "emoji": "string" }` → `200` `{ emoji, count, user_ids }`.

Eventos WebSocket de DM (entregues no tópico `user:<user_id>`):
- Inbound (front → server): `dm.message` (`{ conversation_id, content, reply_to_message_id?, attachment_ids? }`), `dm.typing.start`, `dm.typing.stop` (`{ conversation_id }`).
- Outbound (server → front): `dm.message.created`, `dm.message.updated`, `dm.message.deleted`, `dm.reaction_added`, `dm.reaction_removed`, `dm.typing.start`, `dm.typing.stop`.

## WebSocket

Endpoint autenticado `GET /api/ws`, na mesma base da API (http→ws, https→wss).

Todos os comandos e eventos usam o envelope versionado:

```jsonc
{
  "v": 1,
  "type": "string",
  "topic": "room:<uuid>",
  "ts": "2026-08-27T12:00:00Z",
  "data": {},
}
```

O front rejeita frames sem `v: 1`, tipos desconhecidos e payloads incompatíveis como erro de protocolo.

### Inbound (front → server)

```jsonc
{ "v": 1, "type": "room.subscribe", "topic": "room:<uuid>", "ts": "string", "data": { "room_id": "uuid" } }
{ "v": 1, "type": "room.unsubscribe", "topic": "room:<uuid>", "ts": "string", "data": { "room_id": "uuid" } }
{ "v": 1, "type": "message", "topic": "room:<uuid>", "ts": "string", "data": { "room_id": "uuid", "content": "string", "reply_to_message_id": "uuid (opcional)" } }
{ "v": 1, "type": "typing.start", "topic": "room:<uuid>", "ts": "string", "data": { "room_id": "uuid" } }
{ "v": 1, "type": "typing.stop", "topic": "room:<uuid>", "ts": "string", "data": { "room_id": "uuid" } }
{ "v": 1, "type": "voice.leave", "topic": "room:<uuid>", "ts": "string", "data": { "room_id": "uuid", "sid": "string" } }
```

`voice.leave` avisa o servidor que o usuário saiu da call, para a presença de voz cair na hora em vez de esperar o webhook do LiveKit. O front envia ao desligar a chamada e no `pagehide` da página, imediatamente antes de desconectar do LiveKit, com `room_id` e `sid`, o sid do participante LiveKit daquela sessão (a identidade do usuário vem do socket). O `sid` limita a saída àquela sessão, sem derrubar outra aba do mesmo usuário. É best-effort: não é enviado sem `sid` (conexão ainda não estabelecida) nem com o socket fechado, não entra em fila e não espera resposta. Não é enviado no fluxo de ausência (`voice.away.*`). O servidor ignora repetições do mesmo `sid` dentro de 1 s.

`room.subscribe` é autorizado pelo backend pela política de acesso da sala: salas `staff_only` exigem `mod`/`admin`. A ausência de erro depois do envio não confirma a inscrição; uma inscrição negada é silenciosa na versão atual.

**Heartbeat**: o front envia `{"type":"ping"}` a cada 25 s e reinicia um watchdog de 120 s a cada frame recebido; se nenhum `{"type":"pong"}` chegar dentro da janela, fecha a conexão e reconecta com backoff. Esse contrato exige o heartbeat do backend `vozzera` (`internal/chat`, `CmdPing`/`EventPong`) **implantado antes** deste front; sem ele, o watchdog derruba e reconecta a conexão a cada 2 minutos.

A mensagem inbound pode incluir `attachment_ids` (até 10 IDs únicos pertencentes ao remetente). O texto pode ficar vazio quando houver anexo. O envio e o vínculo dos anexos ocorrem na mesma transação.

### Outbound (server → front)

Os eventos de uma sala usam o tópico `room:<uuid>`. A lista de salas usa `app:rooms:members` (quem não é staff) e `app:rooms:staff` (mod/admin), assinados pelo servidor na conexão. Sala `staff_only` nunca é anunciada em `app:rooms:members`: quando vira restrita, quem não é staff recebe `room.deleted`. O `topic` do envelope de `room.deleted` é sempre `room:<uuid>`, mesmo quando entregue pela lista.

Eventos de mensagem:

```jsonc
{ "v": 1, "type": "message.created", "topic": "room:<uuid>", "ts": "string", "data": { "id": "uuid", "room_id": "uuid", "user_id": "uuid", "username": "string", "content": "string", "created_at": "string", "reply_to": { "id": "uuid", "username": "string", "content": "string" } | null, "reactions": [{ "emoji": "🎉", "count": 2, "user_ids": ["..."] }] } }
{ "v": 1, "type": "message.updated", "topic": "room:<uuid>", "ts": "string", "data": { "content_id": "uuid", "room_id": "uuid", "user_id": "uuid", "content": "string" } }
{ "v": 1, "type": "message.deleted", "topic": "room:<uuid>", "ts": "string", "data": { "content_id": "uuid", "room_id": "uuid", "user_id": "uuid", "is_mod": true } }
```

`message.created` também carrega `attachments` com ID, tipo, tamanho, URL e expiração; é uma lista vazia para mensagens sem imagens.

`message.created` carrega `reactions` como um campo novo e aditivo: é sempre um array (nunca `null`), ordenado pelo `created_at` da primeira reação de cada emoji, e um cliente antigo que o ignore continua funcionando.

Eventos de reação:

```jsonc
{ "v": 1, "type": "reaction_added" | "reaction_removed", "topic": "room:<uuid>", "ts": "string", "data": { "message_id": "uuid", "emoji": "string", "user_id": "uuid", "username": "string", "count": 2 } }
```

Eventos de sala:

```jsonc
{ "v": 1, "type": "room.created" | "room.updated", "topic": "string", "ts": "string", "data": { "id": "uuid", "name": "string", "has_voice": false, "staff_only": false, "created_at": "string" } }
{ "v": 1, "type": "room.deleted", "topic": "room:<uuid>", "ts": "string", "data": { "id": "uuid", "is_mod": true } }
```

Digitação e presença de voz:

```jsonc
{ "v": 1, "type": "typing.start" | "typing.stop", "topic": "room:<uuid>", "ts": "string", "data": { "user_id": "uuid", "username": "string" } }
{ "v": 1, "type": "voice.presence.joined" | "voice.presence.left" | "voice.presence.snapshot", "topic": "room:<uuid>", "ts": "string", "data": [{ "sid": "string", "user_id": "string", "username": "string", "streaming": true }] }
{ "v": 1, "type": "voice.session.snapshot", "topic": "room:<uuid>", "ts": "string", "data": { "started_at": "string (ISO UTC, ms, Z)" | null } }
{ "v": 1, "type": "user.online" | "user.offline", "topic": "__presence__", "ts": "string", "data": { "user_id": "string", "username": "string" } }
{ "v": 1, "type": "user.profile.updated", "topic": "__presence__", "ts": "string", "data": { "user_id": "string", "username": "string", "display_name": "string", "bio": "string", "status_text": "string", "avatar_url": "string" } }
{ "v": 1, "type": "presence.snapshot", "topic": "__presence__", "ts": "string", "data": { "online": 5, "offline": 3, "total": 8, "online_users": [{ "user_id": "string", "username": "string" }], "offline_users": [{ "user_id": "string", "username": "string" }] } }
```

Regras:

- O servidor esquece as inscrições a cada conexão. O front reenvia `room.subscribe` para as salas desejadas no `open` e em cada reconexão.
- Sem otimismo na UI: a mensagem aparece quando o eco volta (não há `client_msg_id` pra deduplicar).
- Uma inscrição negada não confirma estado local nem produz mensagem otimista; sem eco, o histórico permanece íntegro.
- `room.created`, `room.updated` e `room.deleted` atualizam a lista local; exclusão também remove o histórico local sem encerrar o WebSocket.
- **Digitando**: o front só manda `typing.start` depois de 1,5 s digitando (mensagem rápida não anuncia nada) e reenvia no máximo 1x/s. Quem recebe mantém o aviso por 3 s após cada `start`, por 2 s após um `typing.stop`, e tira na hora quando chega a mensagem da pessoa.
- `voice.presence.*` substitui o snapshot da sala na UI de voz; participantes são deduplicados por `user_id` e exibidos na barra lateral.
- `streaming` é opcional e só aparece como `true` para quem transmite a tela. O indicador é visível fora da chamada; assistir continua exigindo entrada na chamada. O servidor reconcilia o estado com o LiveKit também nos ciclos periódicos.
- A abertura e o fechamento de uma live geram som na chamada. O cliente anuncia ao transmissor, pelo canal de dados da chamada, quando começa ou para de assistir; esse aviso é de melhor esforço.
- Mensagens do chat de uma sala de voz geram notificações apenas para participantes dessa chamada. Menções ainda não estão implementadas.
- **Contador global da call** (`voice.session.snapshot`): sempre estado completo; `started_at` é o início da sessão de voz da sala e `null` significa sem sessão ativa. O servidor republica presença e sessão a cada ciclo de hidratação (~30 s) para toda sala que o LiveKit reporta, mesmo sem mudança, além de cada entrada/saída, ao encerrar a sala (`null`) e dentro do snapshot devolvido em `room.subscribe`. O front corrige o desvio de relógio (`ts` do envelope vs. recebimento local) e mostra o mesmo tempo para quem está dentro e fora da call; não há fallback para o tempo da conexão local.
- **Estado vazio é explícito**: presença `[]` junto de `started_at: null` é o estado autoritativo de sala sem call. O front descarta o timer da sala assim que a presença fica vazia, sem esperar o `started_at: null`, porque os dois eventos podem chegar em ordens diferentes.
- Falha do LiveKit não publica nada: ausência de evento não significa sala vazia. Sem snapshot novo, o front mantém o último estado conhecido.
- **Presença global** (`__presence__`): o snapshot inicial de presença (`presence.snapshot`) é enviado automaticamente na conexão WebSocket, contendo estatísticas (`online`, `offline`, `total`) e a lista de usuários online (`online_users`). Os eventos `user.online` e `user.offline` mantêm a lista atualizada durante a sessão. A contagem `total` é atualizada periodicamente no servidor (a cada 15 min) e reflete o total de contas registradas.
- Ao reconectar o WebSocket, o cliente descarta a presença anterior e aguarda novos snapshots das salas de voz assinadas.
- **Códigos de fechamento do WS**: `4001` = sessão revogada (logout em outro lugar ou senha redefinida) → o front desloga. `1001` = servidor reiniciando (deploy), `1013` = cliente lento, `1006` = queda de rede, `1005` = backend antigo → o front confere a sessão em `GET /api/me` e reconecta com backoff.

## Limitações conhecidas

- **Upload e paginação não existem** no backend.
- Início da sessão de voz existe via `voice.session.snapshot`; presença de voz existe via eventos `voice.presence.*`; presença online global existe via eventos `user.online`, `user.offline` e `presence.snapshot` no tópico `__presence__`.
- Inscrição em sala é autorizada no backend, e `mod`/`admin` controlam criação, edição e exclusão de salas.
- Cookie `auth_token` é `SameSite=None; Secure; Partitioned`: como front e API estão em sites diferentes, ele é cookie de terceiro. Sem `Partitioned`, Safari/iOS, Brave e aba anônima do Chrome descartam o cookie e o login "não vai". Safari anterior ao 26.2 continua sem suporte; a solução definitiva é front e API no mesmo domínio registrável.
