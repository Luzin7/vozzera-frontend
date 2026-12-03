# DESIGN-SIZING: escala de tamanho e densidade do Vozzera

Tamanhos de referência para texto, ícone, avatar, linha e coluna do app. Vale para qualquer tela nova ou alterada. Cores, raio e tokens continuam em `src/styles.css`; este documento só trata de tamanho.

## De onde vêm os números

| Sigla | Fonte                                                                                                                                                            | O que é                                                                   |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| D     | CSS compilado do Discord: `https://discord.com/channels/@me` e os arquivos `/assets/*.css` que a página carrega. Densidade padrão, base 16px, lido em 2026-12-03 | Valor encontrado no CSS                                                   |
| D?    | Mesmo CSS                                                                                                                                                        | Valor que não está no CSS (vem do JS ou não foi achado). Não verificado   |
| L     | `https://raw.githubusercontent.com/VoltAgent/awesome-design-md/main/design-md/linear.app/DESIGN.md`                                                              | Escala de espaçamento com base 4. Descreve o site de marketing, não o app |
| M14   | Mockup 14, aprovado pelo dono                                                                                                                                    | Medido no arquivo                                                         |

O repositório `VoltAgent/awesome-design-md` não tem DESIGN.md do Discord, e os que tem (Linear, Raycast, Slack) descrevem páginas de marketing. Nenhum deles dá densidade de linha de chat. Por isso a densidade vem do CSS do Discord e a linguagem visual vem do mockup 14. Do Discord vieram só medidas; marca e cores não.

### Valores do Discord usados como referência

| Elemento                         | Valor                                | Situação |
| -------------------------------- | ------------------------------------ | -------- |
| Texto da mensagem                | 16px, altura de linha 22px           | D        |
| Nome do autor                    | 16px, peso 500                       | D        |
| Prévia de resposta               | 14px, altura de linha 18px           | D        |
| Avatar da mensagem               | 40px                                 | D        |
| Altura de linha do nome do canal | 24px (compacto 20, espaçoso 28)      | D        |
| Linha de membro e de DM          | 42px (compacto 38, espaçoso 48)      | D        |
| Cabeçalho do canal               | 49px                                 | D        |
| Composer                         | mínimo 56px, ícones de 20px          | D        |
| Painel do usuário                | 56px de altura, 12px de padding      | D        |
| Coluna de canais e de membros    | 268px e 264px                        | D        |
| Tamanhos de ícone                | 12, 16, 18, 24, 32                   | D        |
| Altura de controle               | 32 e 40 (campo de texto 44)          | D        |
| Espaçamento                      | 4, 8, 12, 16, 20, 24, 32             | D        |
| Estilos de texto                 | título 14 a 32, corpo 12, 14, 16, 20 | D        |
| Altura total da linha de canal   | não está no CSS                      | D?       |
| Avatar de membro                 | definido por JS                      | D?       |
| Fonte do título do cabeçalho     | não encontrada                       | D?       |
| Avatar do painel do usuário      | não encontrado                       | D?       |
| Tile e controles da chamada      | não encontrados                      | D?       |
| Tamanho da hora da mensagem      | não está no CSS                      | D?       |

Onde a situação é D?, o valor do Vozzera vem do mockup 14 ou é derivado de um valor D, e a tabela abaixo diz qual.

## Escala

| Papel                        | Valor                       | Classe                                               | Fonte                                                                               |
| ---------------------------- | --------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Texto de rótulo e meta       | 12px                        | `text-xs`                                            | D: corpo 12                                                                         |
| Texto secundário             | 14px                        | `text-sm`                                            | D: corpo 14, prévia de resposta 14                                                  |
| Texto de corpo               | 15px                        | `text-[15px]`                                        | M14: 15px. Um degrau abaixo do D (16)                                               |
| Título                       | 16px                        | `text-base`                                          | D: título 16. Cabeçalho da sala, nome no tile, título do chat da chamada            |
| Título do palco              | 18px                        | `text-lg`                                            | D: título 18                                                                        |
| Ícone de qualificador        | 12px                        | `size-3!`                                            | D: ícone 12. Só o cadeado de sala restrita                                          |
| Ícone de indicador           | 16px                        | `h-4 w-4`, `[&_svg]:size-4`                          | D: ícone 16. Mudo na lista, ações que aparecem no hover da linha                    |
| Ícone de linha da sidebar    | 18px                        | `[&_svg]:size-4.5`                                   | D: ícone 18. M14: 18px. Linha de sala e botões de 32px da sidebar no desktop        |
| Ícone de ação                | 20px                        | `h-5 w-5`, `[&_svg]:size-5`                          | D: ícones do composer 20. Cabeçalho, composer, controles da chamada                 |
| Avatar na chamada da sidebar | 24px                        | `h-6 w-6`                                            | Derivado de D: cabe na altura de linha de canal (24). Avatar do Discord aqui é D?   |
| Avatar de lista              | 32px                        | `h-8 w-8`                                            | D? (provável 32). M14: 27px. Lista de membros                                       |
| Avatar do cartão do usuário  | 32px                        | `h-8 w-8`                                            | Derivado de D: painel de 56 menos 12 de padding em cima e embaixo                   |
| Avatar de conversa           | 40px                        | `h-10 w-10`                                          | D: 40                                                                               |
| Avatar de palco              | 56px, 64px a partir de `sm` | `h-14 w-14 sm:h-16 sm:w-16`                          | M14: 58px, ajustado à grade de 4. Tile do Discord é D?                              |
| Linha de sala                | 32px (44px no celular)      | `min-h-11 md:h-8 md:min-h-8`                         | Derivado de D: altura de linha 24 mais 4 em cima e embaixo; igual ao controle de 32 |
| Linha de membro              | 40px                        | `h-10`                                               | M14: 40px. Fica entre o compacto (38) e o padrão (42) do D                          |
| Botão de ação compacto       | 32px (44px no celular)      | `h-11 w-11 md:h-8 md:w-8`                            | D: controle 32. Sidebar: nova sala, painel de voz, configurações                    |
| Botão do composer            | 40px (44px no celular)      | `h-11 w-11 md:h-10 md:w-10`                          | D: controle 40                                                                      |
| Controle da chamada          | 40px (44px no celular)      | `h-11 w-11 md:h-10 md:w-10`                          | D: controle 40. M14: 46px. Controle de chamada do Discord é D?                      |
| Cabeçalho                    | 56px                        | `h-14`                                               | Entre D (49) e M14 (62), na grade de 4                                              |
| Coluna lateral               | 240px                       | `w-60`                                               | Mais estreita que D (268 e 264), mais larga que M14 (218 e 175)                     |
| Medida da mensagem           | 70ch                        | `[&>:not(pre)]:max-w-[70ch]`                         | M14: 70ch. Bloco de código usa a largura toda                                       |
| Espaçamento                  | 4, 8, 12, 16, 24, 32        | `gap-1`, `gap-2`, `gap-3`, `gap-4`, `gap-6`, `gap-8` | L: base 4. D: mesmos valores, mais 20                                               |

Alvo de toque no celular: 44px no mínimo para qualquer botão. As classes `md:` só reduzem o tamanho no desktop.

## Regras

1. Nenhum texto abaixo de 12px, com três exceções: a duração da chamada na linha da sala (11px, porque divide a linha com o nome e os botões), a hora que aparece no hover de mensagem agrupada (11px) e o "zzz" de quem está ausente sobre o avatar pequeno (10px, decorativo).
2. Texto de leitura é 15px. Usar 14px só para informação secundária e 12px só para rótulo e meta.
3. Ícone de ação tem 20px. Na linha da sidebar, 18px. Ícone de 16px fica para indicadores e para ações que só aparecem no hover.
4. Espaço novo sai da escala de 4. Meio degrau (2px, 6px) só dentro de badge e pílula. O código ainda tem 6px em pontos antigos, como o padding do composer; não serve de modelo.
5. A mensagem mantém 70ch de largura. Em tela larga sobra espaço à direita da coluna. Isso é esperado: linha mais longa que isso piora a leitura.
6. As duas colunas laterais têm a mesma largura (240px).
7. Dentro de um `Button` de `src/components/ui`, o tamanho do ícone e a altura são definidos no próprio `Button`. A base aplica `[&_svg]:size-4` e `h-9`, que vencem a classe posta no ícone e o `min-h-*` da linha. Para mudar, a classe vai no `Button`: `[&_svg]:size-4.5`, `md:h-8`. Um ícone que precisa fugir do tamanho da linha usa o sufixo `!` (`size-3!`).
8. Tamanho novo entra aqui com a fonte. Sem fonte D, L ou M14, o valor é derivado de um deles e a conta fica escrita na tabela.

## Palco da chamada

- O tile ocupa a largura do palco com proporção 16:9 e cresce se o conteúdo pedir mais altura. Limites da grade: 672px para uma pessoa (`max-w-2xl`), 896px em duas colunas para 2 a 4 pessoas (`max-w-4xl`), 1152px em três colunas a partir de 5 pessoas em tela `lg` (`max-w-6xl`).
- Com três pessoas, o terceiro tile fica centrado embaixo dos dois primeiros.
- Avatar e nome ficam centrados nos dois eixos. Qualidade da conexão, microfone mudo, mudo total e "silenciado para você" ficam no canto inferior esquerdo. O volume do participante fica no canto inferior direito.
- Espaço entre tiles: 12px (`gap-3`). Espaço entre título, grade e aviso: 16px (`gap-4`).
- A barra de controles tem só ações da chamada: microfone, mudo total, compartilhar tela, mini janela, mostrar ou ocultar participantes (quando há tela compartilhada) e sair.

## Onde ficam as configurações

| Entrada                                         | Lugar                                      | Quem vê                   |
| ----------------------------------------------- | ------------------------------------------ | ------------------------- |
| Configurações da sala                           | Engrenagem na linha da sala, na sidebar    | Quem pode gerenciar salas |
| Configurações do usuário, com "Microfone e voz" | Cartão do usuário, canto inferior esquerdo | Todo mundo                |

Não há entrada de configuração no cabeçalho da chamada nem na barra de controles.

## Papo na chamada

Só um Papo por tela. Com o chat da chamada fechado, ele aparece no aviso de quem está sozinho no palco (32px). Com o chat aberto ao lado do palco, o Papo sai do palco, e o chat vazio mostra o Papo neutro de 48px.
