'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const roku = path.resolve(__dirname, '../../speshtv-roku-github');
const target = path.join(__dirname,'app/i18n.js');
// German, Spanish, Canadian French, Italian, Brazilian Portuguese, Simplified Chinese.
const extra = {
  'Unblock the lower rating first.':'Zuerst die niedrigere Altersstufe freigeben.|Desbloquea primero la clasificación inferior.|Débloquez d’abord le classement inférieur.|Sblocca prima la classificazione inferiore.|Desbloqueie primeiro a classificação inferior.|请先解除对较低分级的屏蔽。',
  'Continue':'Weiter|Continuar|Continuer|Continua|Continuar|继续',
  'Secure PIN entry is unavailable.':'Sichere PIN-Eingabe nicht verfügbar.|No se puede introducir el PIN de forma segura.|La saisie sécurisée du NIP est indisponible.|Inserimento sicuro del PIN non disponibile.|Entrada segura de PIN indisponível.|无法安全输入 PIN 码。',
  'Enter device PIN':'Geräte-PIN eingeben|Introduce el PIN del dispositivo|Entrez le NIP de l’appareil|Inserisci il PIN del dispositivo|Digite o PIN do dispositivo|输入设备 PIN 码',
  'Create device PIN':'Geräte-PIN erstellen|Crea un PIN para el dispositivo|Créez un NIP pour l’appareil|Crea un PIN per il dispositivo|Crie um PIN para o dispositivo|创建设备 PIN 码',
  'Confirm device PIN':'Geräte-PIN bestätigen|Confirma el PIN del dispositivo|Confirmez le NIP de l’appareil|Conferma il PIN del dispositivo|Confirme o PIN do dispositivo|确认设备 PIN 码',
  'Use 4 to 8 digits.':'4 bis 8 Ziffern verwenden.|Usa de 4 a 8 dígitos.|Utilisez de 4 à 8 chiffres.|Usa da 4 a 8 cifre.|Use de 4 a 8 dígitos.|请输入 4 到 8 位数字。',
  'Try again in {seconds} seconds.':'In {seconds} Sekunden erneut versuchen.|Inténtalo de nuevo en {seconds} segundos.|Réessayez dans {seconds} secondes.|Riprova tra {seconds} secondi.|Tente novamente em {seconds} segundos.|请在 {seconds} 秒后重试。',
  'PINs do not match.':'PINs stimmen nicht überein.|Los PIN no coinciden.|Les NIP ne correspondent pas.|I PIN non coincidono.|Os PINs não coincidem.|两次输入的 PIN 码不一致。',
  'Checking PIN…':'PIN wird geprüft…|Verificando el PIN…|Vérification du NIP…|Verifica del PIN…|Verificando o PIN…|正在验证 PIN 码…',
  'Incorrect PIN.':'Falsche PIN.|PIN incorrecto.|NIP incorrect.|PIN errato.|PIN incorreto.|PIN 码错误。',
  'Enable Kids Mode':'Kindermodus aktivieren|Activar modo infantil|Activer le mode enfants|Attiva modalità bambini|Ativar modo infantil|启用儿童模式',
  'Block unrated':'Inhalte ohne Altersfreigabe sperren|Bloquear contenido sin clasificar|Bloquer le contenu non classé|Blocca contenuti senza classificazione|Bloquear conteúdo sem classificação|屏蔽未分级内容',
  'Blocked ratings for this account':'Gesperrte Altersfreigaben für dieses Konto|Clasificaciones bloqueadas para esta cuenta|Classements bloqués pour ce compte|Classificazioni bloccate per questo account|Classificações bloqueadas para esta conta|此账号屏蔽的分级',
  'Blocking a ranked rating also blocks stronger ratings.':'Eine gesperrte Altersstufe sperrt auch höhere Stufen.|Al bloquear una clasificación ordenada, también se bloquean las superiores.|Bloquer un niveau de classement bloque aussi les niveaux supérieurs.|Bloccare un livello di classificazione blocca anche quelli superiori.|Bloquear um nível de classificação também bloqueia os níveis superiores.|屏蔽有等级顺序的分级也会屏蔽更高等级。',
  'Kids Mode hides external catalogs, account switching and Live TV. Set rating limits separately.':'Der Kindermodus blendet externe Kataloge, Kontowechsel und Live-TV aus. Altersgrenzen separat festlegen.|El modo infantil oculta los catálogos externos, el cambio de cuenta y la TV en directo. Configura los límites de edad por separado.|Le mode enfants masque les catalogues externes, le changement de compte et la télé en direct. Réglez les limites d’âge séparément.|La modalità bambini nasconde i cataloghi esterni, il cambio di account e la TV in diretta. Imposta a parte i limiti di età.|O modo infantil oculta catálogos externos, troca de conta e TV ao vivo. Defina os limites de idade separadamente.|儿童模式会隐藏外部目录、账号切换和电视直播。请单独设置分级限制。',
  'Could not load server ratings.':'Altersfreigaben vom Server konnten nicht geladen werden.|No se pudieron cargar las clasificaciones del servidor.|Impossible de charger les classements du serveur.|Impossibile caricare le classificazioni del server.|Não foi possível carregar as classificações do servidor.|无法加载服务器分级。',
  'Restricted by parental controls':'Durch Kindersicherung gesperrt|Bloqueado por el control parental|Bloqué par le contrôle parental|Bloccato dal controllo genitori|Bloqueado pelo controle dos pais|受家长控制限制',
  'Unable to verify rating':'Altersfreigabe konnte nicht überprüft werden|No se pudo verificar la clasificación por edades|Impossible de vérifier le classement|Impossibile verificare la classificazione per età|Não foi possível verificar a classificação indicativa|无法验证年龄分级',
  'OK · Full screen    Back · Stop preview':'OK · Vollbild    Zurück · Vorschau beenden|OK · Pantalla completa    Atrás · Detener vista previa|OK · Plein écran    Retour · Arrêter l’aperçu|OK · Schermo intero    Indietro · Interrompi anteprima|OK · Tela cheia    Voltar · Parar prévia|确定 · 全屏    返回 · 停止预览',
  'Name':'Name|Nombre|Nom|Nome|Nome|名称',
  'Date added':'Hinzugefügt am|Fecha de incorporación|Date d’ajout|Data di aggiunta|Data de adição|添加日期',
  'Release date':'Veröffentlichungsdatum|Fecha de estreno|Date de sortie|Data di uscita|Data de lançamento|上映日期',
  'Genres':'Genres|Géneros|Genres|Generi|Gêneros|类型',
  'Play ({0})':'Abspielen ({0})|Reproducir ({0})|Lire ({0})|Riproduci ({0})|Reproduzir ({0})|播放（{0}）',
  'Play next episode automatically':'Nächste Folge automatisch abspielen|Reproducir el siguiente episodio automáticamente|Lire automatiquement le prochain épisode|Riproduci automaticamente il prossimo episodio|Reproduzir o próximo episódio automaticamente|自动播放下一集',
  'Animations':'Animationen|Animaciones|Animations|Animazioni|Animações|动画',
  'Show progress':'Fortschritt anzeigen|Mostrar progreso|Afficher la progression|Mostra avanzamento|Mostrar progresso|显示进度',
  'Profiles':'Profile|Perfiles|Profils|Profili|Perfis|个人资料',
  'Music & photos':'Musik und Fotos|Música y fotos|Musique et photos|Musica e foto|Música e fotos|音乐与照片',
  'Results':'Ergebnisse|Resultados|Résultats|Risultati|Resultados|结果',
  'Browse':'Durchsuchen|Explorar|Parcourir|Sfoglia|Explorar|浏览',
  'Media':'Medien|Contenido multimedia|Médias|Contenuti multimediali|Mídia|媒体',
  'Untitled':'Ohne Titel|Sin título|Sans titre|Senza titolo|Sem título|无标题',
  'Could not load media.':'Medien konnten nicht geladen werden.|No se pudo cargar el contenido.|Impossible de charger le média.|Impossibile caricare i contenuti.|Não foi possível carregar a mídia.|无法加载媒体。',
  'Unsupported playlist item.':'Nicht unterstützter Wiedergabelisteneintrag.|Elemento de lista no compatible.|Élément de liste non pris en charge.|Elemento della playlist non supportato.|Item da playlist não compatível.|不支持此播放列表项。',
  'No items found.':'Keine Einträge gefunden.|No se encontraron elementos.|Aucun élément trouvé.|Nessun elemento trovato.|Nenhum item encontrado.|未找到项目。',
  'Media session unavailable.':'Mediensitzung nicht verfügbar.|Sesión multimedia no disponible.|Session multimédia indisponible.|Sessione multimediale non disponibile.|Sessão de mídia indisponível.|媒体会话不可用。',
  'Slideshow':'Diashow|Presentación|Diaporama|Presentazione|Apresentação de slides|幻灯片',
  'Now playing':'Aktuelle Wiedergabe|En reproducción|Lecture en cours|In riproduzione|Reproduzindo agora|正在播放',
  'Previous':'Zurück|Anterior|Précédent|Precedente|Anterior|上一个',
  'Pause':'Pause|Pausa|Pause|Pausa|Pausar|暂停',
  'Could not display photo.':'Foto konnte nicht angezeigt werden.|No se pudo mostrar la foto.|Impossible d’afficher la photo.|Impossibile mostrare la foto.|Não foi possível exibir a foto.|无法显示照片。',
  'Could not play song.':'Titel konnte nicht abgespielt werden.|No se pudo reproducir la canción.|Impossible de lire la chanson.|Impossibile riprodurre il brano.|Não foi possível reproduzir a música.|无法播放歌曲。',
  'Digital release':'Digitale Veröffentlichung|Estreno digital|Sortie numérique|Uscita digitale|Lançamento digital|数字发行',
  'Physical release':'Veröffentlichung auf Disc|Lanzamiento en formato físico|Sortie sur support physique|Uscita su supporto fisico|Lançamento em mídia física|实体发行',
  'In cinemas':'Im Kino|En cines|Au cinéma|Al cinema|Nos cinemas|院线上映',
  'Time unavailable':'Uhrzeit unbekannt|Hora no disponible|Heure inconnue|Orario non disponibile|Horário indisponível|时间未知',
  'Eastern time':'US-Ostküstenzeit|Hora del Este|Heure de l’Est|Ora orientale USA|Horário do leste dos EUA|美国东部时间',
  'events':'Termine|eventos|événements|eventi|eventos|个活动',
  'Series available':'Serie verfügbar|Serie disponible|Série disponible|Serie disponibile|Série disponível|剧集可用',
  'Unavailable in library':'Nicht in der Mediathek|No disponible en la biblioteca|Absent de la bibliothèque|Non disponibile nella libreria|Indisponível na biblioteca|媒体库中不可用',
  'No events':'Keine Termine|Sin eventos|Aucun événement|Nessun evento|Nenhum evento|暂无活动',
  'Completed':'Abgeschlossen|Completado|Terminé|Completato|Concluído|已完成',
  'TV network':'Fernsehsender|Cadena de televisión|Réseau de télévision|Rete televisiva|Rede de TV|电视网',
  'Search results':'Suchergebnisse|Resultados de búsqueda|Résultats de recherche|Risultati della ricerca|Resultados da pesquisa|搜索结果',
  'Unexpected Seerr response':'Unerwartete Antwort von Seerr|Respuesta inesperada de Seerr|Réponse inattendue de Seerr|Risposta imprevista da Seerr|Resposta inesperada do Seerr|Seerr 响应异常',
  'No results.':'Keine Ergebnisse.|Sin resultados.|Aucun résultat.|Nessun risultato.|Nenhum resultado.|无结果。',
  'Could not load Seerr.':'Seerr konnte nicht geladen werden.|No se pudo cargar Seerr.|Impossible de charger Seerr.|Impossibile caricare Seerr.|Não foi possível carregar o Seerr.|无法加载 Seerr。',
  'Remove from watchlist':'Von der Merkliste entfernen|Quitar de mi lista|Retirer de ma liste|Rimuovi dalla lista|Remover da lista|从待看列表移除',
  'Watchlist updated':'Merkliste aktualisiert|Lista actualizada|Liste mise à jour|Lista aggiornata|Lista atualizada|待看列表已更新',
  'Cancel pending request':'Offene Anfrage stornieren|Cancelar solicitud pendiente|Annuler la demande en attente|Annulla richiesta in sospeso|Cancelar pedido pendente|取消待处理的请求',
  'Cancel this pending request?':'Diese offene Anfrage stornieren?|¿Cancelar esta solicitud pendiente?|Annuler cette demande en attente ?|Annullare questa richiesta in sospeso?|Cancelar este pedido pendente?|取消此待处理的请求？',
  'Request cancelled':'Anfrage storniert|Solicitud cancelada|Demande annulée|Richiesta annullata|Pedido cancelado|请求已取消',
  'Selected seasons':'Ausgewählte Staffeln|Temporadas seleccionadas|Saisons sélectionnées|Stagioni selezionate|Temporadas selecionadas|已选季',
  'Request submitted':'Anfrage gesendet|Solicitud enviada|Demande envoyée|Richiesta inviata|Pedido enviado|请求已提交',
  'Could not load details.':'Details konnten nicht geladen werden.|No se pudieron cargar los detalles.|Impossible de charger les détails.|Impossibile caricare i dettagli.|Não foi possível carregar os detalhes.|无法加载详情。',
  'Invalid network ID':'Ungültige Sender-ID|ID de cadena no válido|Identifiant de réseau invalide|ID rete non valido|ID de rede inválido|电视网 ID 无效',
  'Request HD':'HD anfragen|Solicitar HD|Demander en HD|Richiedi HD|Solicitar HD|请求高清版',
  'Subtitles: Off':'Untertitel: Aus|Subtítulos: Desactivados|Sous-titres : désactivés|Sottotitoli: disattivati|Legendas: desativadas|字幕：关闭',
  'Sign in to Jellyfin first':'Zuerst bei Jellyfin anmelden|Inicia sesión en Jellyfin primero|Connectez-vous d’abord à Jellyfin|Accedi prima a Jellyfin|Entre no Jellyfin primeiro|请先登录 Jellyfin',
  'Enter an HTTP or HTTPS server URL':'HTTP- oder HTTPS-Serveradresse eingeben|Introduce una URL de servidor HTTP o HTTPS|Entrez une URL de serveur HTTP ou HTTPS|Inserisci un URL HTTP o HTTPS del server|Insira uma URL de servidor HTTP ou HTTPS|请输入 HTTP 或 HTTPS 服务器地址',
  'Invalid Jellyfin login response':'Ungültige Anmeldeantwort von Jellyfin|Respuesta de inicio de sesión de Jellyfin no válida|Réponse de connexion Jellyfin invalide|Risposta di accesso Jellyfin non valida|Resposta de login do Jellyfin inválida|Jellyfin 登录响应无效',
  'No playable media source':'Keine abspielbare Quelle|No hay fuentes reproducibles|Aucune source lisible|Nessuna sorgente riproducibile|Nenhuma fonte reproduzível|没有可播放的媒体源',
  'Unable to play this video':'Video kann nicht abgespielt werden|No se puede reproducir este vídeo|Impossible de lire cette vidéo|Impossibile riprodurre il video|Não foi possível reproduzir este vídeo|无法播放此视频',
  'Unexpected playback server':'Unerwarteter Wiedergabeserver|Servidor de reproducción inesperado|Serveur de lecture inattendu|Server di riproduzione imprevisto|Servidor de reprodução inesperado|播放服务器异常',
  'Account unavailable. Sign in again.':'Konto nicht verfügbar. Erneut anmelden.|Cuenta no disponible. Vuelve a iniciar sesión.|Compte indisponible. Reconnectez-vous.|Account non disponibile. Accedi di nuovo.|Conta indisponível. Entre novamente.|账户不可用。请重新登录。',
  'Unexpected Jellyfin user.':'Unerwarteter Jellyfin-Benutzer.|Usuario de Jellyfin inesperado.|Utilisateur Jellyfin inattendu.|Utente Jellyfin imprevisto.|Usuário do Jellyfin inesperado.|Jellyfin 用户异常。',
  'Unsafe viewing profile permissions.':'Unsichere Profilberechtigungen.|Permisos de perfil inseguros.|Autorisations de profil non sécurisées.|Autorizzazioni del profilo non sicure.|Permissões de perfil inseguras.|观看资料权限不安全。',
  'Forget':'Entfernen|Olvidar|Oublier|Dimentica|Esquecer|忘记',
  'Cancel Quick Connect':'Schnellverbindung abbrechen|Cancelar conexión rápida|Annuler la connexion rapide|Annulla connessione rapida|Cancelar Quick Connect|取消快速连接',
  'Requesting code…':'Code wird angefordert…|Solicitando código…|Demande du code…|Richiesta codice…|Solicitando código…|正在请求验证码…',
  'Quick Connect unavailable.':'Schnellverbindung nicht verfügbar.|Conexión rápida no disponible.|Connexion rapide indisponible.|Connessione rapida non disponibile.|Quick Connect indisponível.|快速连接不可用。',
  'In Jellyfin, open Quick Connect and enter ':'In Jellyfin die Schnellverbindung öffnen und diesen Code eingeben: |En Jellyfin, abre Conexión rápida e introduce |Dans Jellyfin, ouvrez Connexion rapide et entrez |In Jellyfin, apri Connessione rapida e inserisci |No Jellyfin, abra o Quick Connect e digite |在 Jellyfin 中打开快速连接并输入',
  'Invalid Jellyfin login.':'Ungültige Jellyfin-Anmeldung.|Inicio de sesión de Jellyfin no válido.|Connexion Jellyfin invalide.|Accesso Jellyfin non valido.|Login do Jellyfin inválido.|Jellyfin 登录无效。',
  'Code expired. Try Quick Connect again.':'Code abgelaufen. Schnellverbindung erneut versuchen.|Código caducado. Reintenta la conexión rápida.|Code expiré. Réessayez la connexion rapide.|Codice scaduto. Riprova la connessione rapida.|Código expirado. Tente o Quick Connect novamente.|验证码已过期。请重试快速连接。',
  'Quick Connect disabled or expired.':'Schnellverbindung deaktiviert oder abgelaufen.|Conexión rápida desactivada o caducada.|Connexion rapide désactivée ou expirée.|Connessione rapida disattivata o scaduta.|Quick Connect desativado ou expirado.|快速连接已禁用或过期。',
  'Show profiles at launch':'Profile beim Start anzeigen|Mostrar perfiles al iniciar|Afficher les profils au démarrage|Mostra profili all’avvio|Mostrar perfis ao iniciar|启动时显示个人资料',
  'Viewing profiles':'Wiedergabeprofile|Perfiles de visualización|Profils de visionnement|Profili di visione|Perfis de visualização|观看资料',
  'Accounts':'Konten|Cuentas|Comptes|Account|Contas|账户',
  'Add account or server':'Konto oder Server hinzufügen|Añadir cuenta o servidor|Ajouter un compte ou un serveur|Aggiungi account o server|Adicionar conta ou servidor|添加账户或服务器',
  'Return to main account':'Zurück zum Hauptkonto|Volver a la cuenta principal|Revenir au compte principal|Torna all’account principale|Voltar à conta principal|返回主账户',
  'Edit profile':'Profil bearbeiten|Editar perfil|Modifier le profil|Modifica profilo|Editar perfil|编辑个人资料',
  'Create profile':'Profil erstellen|Crear perfil|Créer un profil|Crea profilo|Criar perfil|创建个人资料',
  'Profile name':'Profilname|Nombre del perfil|Nom du profil|Nome del profilo|Nome do perfil|资料名称',
  'Save profile':'Profil speichern|Guardar perfil|Enregistrer le profil|Salva profilo|Salvar perfil|保存个人资料',
  'Use 1–24 characters for the profile name.':'1–24 Zeichen für den Profilnamen verwenden.|Usa entre 1 y 24 caracteres para el nombre del perfil.|Utilisez de 1 à 24 caractères pour le nom du profil.|Usa da 1 a 24 caratteri per il nome del profilo.|Use de 1 a 24 caracteres no nome do perfil.|资料名称应为 1 至 24 个字符。',
  'Profile unavailable or three profiles already exist.':'Profil nicht verfügbar oder bereits drei Profile vorhanden.|Perfil no disponible o ya existen tres perfiles.|Profil indisponible ou trois profils existent déjà.|Profilo non disponibile o esistono già tre profili.|Perfil indisponível ou já existem três perfis.|资料不可用或已有三个资料。',
  'Invalid viewing profile.':'Ungültiges Wiedergabeprofil.|Perfil de visualización no válido.|Profil de visionnement invalide.|Profilo di visione non valido.|Perfil de visualização inválido.|观看资料无效。',
  'Viewing profiles unavailable. Check SpeshTV Core on this server.':'Profile nicht verfügbar. SpeshTV Core auf diesem Server prüfen.|Perfiles no disponibles. Comprueba SpeshTV Core en este servidor.|Profils indisponibles. Vérifiez SpeshTV Core sur ce serveur.|Profili non disponibili. Verifica SpeshTV Core su questo server.|Perfis indisponíveis. Verifique o SpeshTV Core neste servidor.|观看资料不可用。请检查此服务器上的 SpeshTV Core。',
  'Guide':'Programmführer|Guía|Guide|Guida|Guia|节目指南',
  'Favorite channels':'Lieblingssender|Canales favoritos|Chaînes favorites|Canali preferiti|Canais favoritos|收藏频道',
  'Scheduled':'Geplant|Programado|Planifié|Programmato|Agendado|已安排',
  'Channel, number or tag':'Sender, Nummer oder Tag|Canal, número o etiqueta|Chaîne, numéro ou étiquette|Canale, numero o tag|Canal, número ou etiqueta|频道、编号或标签',
  'Watch channel':'Sender ansehen|Ver canal|Regarder la chaîne|Guarda canale|Assistir ao canal|观看频道',
  'Recording scheduled':'Aufnahme geplant|Grabación programada|Enregistrement planifié|Registrazione programmata|Gravação agendada|已安排录制',
  'No listings':'Keine Programmdaten|Sin programación|Aucun programme|Nessun programma|Sem programação|暂无节目',
  '−2 hours':'−2 Stunden|−2 horas|−2 heures|−2 ore|−2 horas|−2 小时',
  '+2 hours':'+2 Stunden|+2 horas|+2 heures|+2 ore|+2 horas|+2 小时',
  'No matching channels. Clear filters to see all.':'Keine passenden Sender. Filter zurücksetzen, um alle zu sehen.|Sin coincidencias. Borra los filtros para ver todos los canales.|Aucune chaîne trouvée. Effacez les filtres pour tout voir.|Nessun canale trovato. Cancella i filtri per vederli tutti.|Nenhum canal encontrado. Limpe os filtros para ver todos.|没有匹配的频道。清除筛选条件以查看全部。',
  'No channels available':'Keine Sender verfügbar|No hay canales disponibles|Aucune chaîne disponible|Nessun canale disponibile|Nenhum canal disponível|暂无可用频道',
  'No favorites yet. Select ☆ beside a channel.':'Noch keine Favoriten. Neben einem Sender ☆ wählen.|Aún no hay favoritos. Selecciona ☆ junto a un canal.|Aucun favori. Sélectionnez ☆ à côté d’une chaîne.|Nessun preferito. Seleziona ☆ accanto a un canale.|Sem favoritos. Selecione ☆ ao lado de um canal.|暂无收藏。请选择频道旁的 ☆。',
  'No recordings':'Keine Aufnahmen|Sin grabaciones|Aucun enregistrement|Nessuna registrazione|Nenhuma gravação|暂无录制',
  'Listings unavailable.':'Programmdaten nicht verfügbar.|Programación no disponible.|Programmation indisponible.|Guida non disponibile.|Programação indisponível.|节目单不可用。',
  'Local trailers':'Lokale Trailer|Tráilers locales|Bandes-annonces locales|Trailer locali|Trailers locais|本地预告片',
  'Subtitle languages, up to five comma-separated codes':'Untertitelsprachen, bis zu fünf durch Kommas getrennte Codes|Idiomas de subtítulos, hasta cinco códigos separados por comas|Langues des sous-titres, jusqu’à cinq codes séparés par des virgules|Lingue dei sottotitoli, fino a cinque codici separati da virgole|Idiomas das legendas, até cinco códigos separados por vírgulas|字幕语言，最多五个代码，以英文逗号分隔',
  'Search subtitles':'Untertitel suchen|Buscar subtítulos|Rechercher des sous-titres|Cerca sottotitoli|Buscar legendas|搜索字幕',
  'Enter up to five language codes, e.g. eng,spa':'Bis zu fünf Sprachcodes eingeben, z. B. eng,spa|Introduce hasta cinco códigos de idioma, p. ej. eng,spa|Entrez jusqu’à cinq codes de langue, p. ex. eng,spa|Inserisci fino a cinque codici lingua, es. eng,spa|Insira até cinco códigos de idioma, ex. eng,spa|请输入最多五个语言代码，例如 eng,spa',
  'Searching subtitles...':'Untertitel werden gesucht…|Buscando subtítulos…|Recherche de sous-titres…|Ricerca sottotitoli…|Buscando legendas…|正在搜索字幕…',
  'Hash match':'Hash stimmt überein|Hash coincidente|Hachage identique|Hash corrispondente|Hash correspondente|哈希匹配',
  'Download':'Herunterladen|Descargar|Télécharger|Scarica|Baixar|下载',
  'Already downloaded':'Bereits heruntergeladen|Ya descargado|Déjà téléchargé|Già scaricato|Já baixado|已下载',
  'Subtitle downloaded. Reopen details to refresh tracks.':'Untertitel heruntergeladen. Details erneut öffnen, um Spuren zu aktualisieren.|Subtítulos descargados. Vuelve a abrir los detalles para actualizar las pistas.|Sous-titres téléchargés. Rouvrez les détails pour actualiser les pistes.|Sottotitoli scaricati. Riapri i dettagli per aggiornare le tracce.|Legenda baixada. Reabra os detalhes para atualizar as faixas.|字幕已下载。请重新打开详情以刷新轨道。',
  'No subtitles found':'Keine Untertitel gefunden|No se encontraron subtítulos|Aucun sous-titre trouvé|Nessun sottotitolo trovato|Nenhuma legenda encontrada|未找到字幕',
  'unavailable':'nicht verfügbar|no disponible|indisponible|non disponibile|indisponível|不可用',
  ' (external)':' (extern)| (externo)| (externe)| (esterno)| (externo)|（外挂）',
  ' min':' Min.| min| min| min| min| 分钟',
  'Connecting…':'Verbindung wird hergestellt…|Conectando…|Connexion…|Connessione…|Conectando…|正在连接…',
  'Sign out of SpeshTV?':'Von SpeshTV abmelden?|¿Cerrar sesión en SpeshTV?|Se déconnecter de SpeshTV ?|Uscire da SpeshTV?|Sair do SpeshTV?|退出 SpeshTV？',
  'Username':'Benutzername|Usuario|Nom d’utilisateur|Nome utente|Usuário|用户名',
  'Password':'Passwort|Contraseña|Mot de passe|Password|Senha|密码',
  'Use device language':'Gerätesprache verwenden|Usar idioma del dispositivo|Utiliser la langue de l’appareil|Usa lingua del dispositivo|Usar idioma do dispositivo|使用设备语言',
  'Server URL (https://…)':'Server-URL (https://…)|URL del servidor (https://…)|URL du serveur (https://…)|URL del server (https://…)|URL do servidor (https://…)|服务器地址 (https://…)',
  'Connect to your Jellyfin server.':'Mit deinem Jellyfin-Server verbinden.|Conéctate a tu servidor Jellyfin.|Connectez-vous à votre serveur Jellyfin.|Connettiti al tuo server Jellyfin.|Conecte-se ao seu servidor Jellyfin.|连接到你的 Jellyfin 服务器。',
  'Loading your library…':'Mediathek wird geladen…|Cargando tu biblioteca…|Chargement de votre bibliothèque…|Caricamento della libreria…|Carregando sua biblioteca…|正在加载媒体库…',
  'No media loaded. Check your server connection or library access.':'Keine Medien geladen. Serververbindung oder Zugriff prüfen.|No se cargó contenido. Comprueba la conexión o los permisos.|Aucun média chargé. Vérifiez la connexion ou les droits d’accès.|Nessun contenuto caricato. Verifica la connessione o i permessi.|Nenhuma mídia carregada. Verifique a conexão ou as permissões.|未加载媒体。请检查服务器连接或媒体库权限。',
  'Movies and series':'Filme und Serien|Películas y series|Films et séries|Film e serie|Filmes e séries|电影和剧集',
  'Load more':'Mehr laden|Cargar más|Afficher plus|Carica altro|Carregar mais|加载更多',
  'No results':'Keine Ergebnisse|Sin resultados|Aucun résultat|Nessun risultato|Nenhum resultado|无结果',
  'No episodes available':'Keine Folgen verfügbar|No hay episodios disponibles|Aucun épisode disponible|Nessun episodio disponibile|Nenhum episódio disponível|暂无剧集',
  'Start over':'Von vorne beginnen|Ver desde el inicio|Recommencer|Ricomincia|Recomeçar|从头播放',
  'View details':'Details anzeigen|Ver detalles|Voir les détails|Vedi dettagli|Ver detalhes|查看详情',
  'Recently added':'Kürzlich hinzugefügt|Añadido recientemente|Ajouts récents|Aggiunti di recente|Adicionados recentemente|最近添加',
  'Request media':'Medien anfragen|Solicitar contenido|Demander du contenu|Richiedi contenuti|Solicitar mídia|请求媒体',
  'My requests':'Meine Anfragen|Mis solicitudes|Mes demandes|Le mie richieste|Minhas solicitações|我的请求',
  'Program guide':'Programmführer|Guía de programación|Guide télé|Guida TV|Guia de programação|节目指南',
  'Playback speed':'Wiedergabegeschwindigkeit|Velocidad de reproducción|Vitesse de lecture|Velocità di riproduzione|Velocidade de reprodução|播放速度',
  'Switch user':'Benutzer wechseln|Cambiar usuario|Changer d’utilisateur|Cambia utente|Trocar usuário|切换用户'
};
function placeholders(text) {
  return (text.match(/\{\w+\}/g) || []).sort().join('|');
}
function extend(rows, directory) {
  const labels = new Set(['Sign in','Sign out','Continue watching','Up next','Loading…',
    'Add to favorites','Remove from favorites','Mark as watched','Mark as unwatched',
    'Parental controls','Sort by','Cancel recording','Record series','Movies and TV shows',
    'Upcoming movies','TV shows','Advanced options','Quality profile','Root folder',
    'Not requested','Add to watchlist','All seasons']);
  const read = file => JSON.parse(fs.readFileSync(path.join(directory,file),'utf8').replace(/^\uFEFF/,''));
  for (const file of fs.readdirSync(directory).sort()) {
    if (!/^labels-.*\.json$/.test(file)) continue;
    const list = read(file);
    if (!Array.isArray(list) || list.some(s => typeof s !== 'string' || !s.trim())) throw Error(file);
    list.forEach(s => labels.add(s));
  }
  for (const file of ['translations.json','module-translations.json']) {
    if (!fs.existsSync(path.join(directory,file))) continue;
    const map = read(file);
    if (!map || typeof map !== 'object' || Array.isArray(map)) throw Error(file);
    for (const [key,line] of Object.entries(map)) {
      const fields = typeof line === 'string' ? line.split('|') : [];
      if (!key.trim() || fields.length !== 6 || fields.some(v => !v.trim())) throw Error(file+' · '+key);
      const expected = placeholders(key);
      if (fields.some(value => placeholders(value) !== expected)) throw Error(file+' · placeholder mismatch · '+key);
      rows.set(key,[key,rows.get(key)?.[1] || key,...fields]);
    }
  }
  // Resolve known UI spellings at build time, never case-fold media titles.
  const normalize = s => s.toLowerCase().replace(/…/g,'...');
  const aliases = new Map(Array.from(rows, ([key,values]) => [normalize(key),values]));
  for (const key of labels) {
    if (rows.has(key)) continue;
    const values = aliases.get(normalize(key));
    if (!values) console.warn('Missing translation: '+key);
    rows.set(key,values ? [key,key.replace(/avorite/g,'avourite'),...values.slice(2)] : Array(8).fill(key));
  }
}
module.exports = {extend};
if (require.main === module) (async () => {
  const {catalog, locales} = await import(pathToFileURL(path.join(roku,'scripts/ui-locales.mjs')));
  const tables = await Promise.all(locales.map(id => catalog(roku,id)));
  const rows = new Map();
  for (const [key,en] of tables[0]) {
    const values = tables.map(table => table.get(key) || en);
    if (values.some(v => v !== key)) rows.set(key,values);
  }
  for (const [key,line] of Object.entries(extra)) {
    const values = [key,key,...line.split('|')];
    if (values.length !== locales.length) throw Error(key);
    rows.set(key,values);
  }
  // Keep complete labels for controls that pass the assembled text to el().
  for (const state of ['On','Off']) {
    const label = rows.get('Show profiles at launch').map((s,i) =>
      s + (i === 7 ? '：' : i === 4 ? ' : ' : ': ') + rows.get(state)[i]);
    rows.set(label[0],label);
  }
  const urlPrompt = rows.get('Enter an HTTP or HTTPS server URL').map((s,i) => s + (i === 7 ? '。' : '.'));
  rows.set(urlPrompt[0],urlPrompt);
  for (const key of ['Favorite channels','No favorites yet. Select ☆ beside a channel.']) {
    rows.get(key)[1] = key.replace(/avorite/, 'avourite');
  }
  extend(rows,__dirname);
  const marker = '// Generated by ../localize.cjs';
  const source = fs.readFileSync(target,'utf8').split(marker)[0];
  fs.writeFileSync(target,source + marker + '\n})(' + JSON.stringify(locales) + ', [\n' +
    Array.from(rows, ([key,values]) => JSON.stringify([key,...values])).join(',\n') + '\n]);\n');
})();
