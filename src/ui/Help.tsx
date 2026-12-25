import { useEffect, useRef } from 'react';

export function Help({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) { d.showModal(); d.querySelector('h2')?.focus(); d.scrollTop = 0; } }, []);
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} aria-labelledby="aiuto">
      <div className="sheet">
        <h2 id="aiuto" tabIndex={-1}>Come funziona</h2>
        <h3>Muoversi</h3>
        <ul>
          <li>Trascina per girare la vista, usa la rotella o due dita per avvicinarti.</li>
          <li>Tocca un corpo o il suo nome per raggiungerlo. «Con le lune» inquadra il pianeta con le lune principali.</li>
          <li>Passa il mouse su una traiettoria per leggere chi ci passa, quando, a che distanza e a che velocità. Un clic, o un tocco, fissa il riquadro: da lì puoi raggiungere il corpo o portare il tempo a quella data. Se il riquadro al passaggio ti disturba, spegnilo in Mostra: il clic continua a funzionare.</li>
        </ul>
        <h3>Vedere le superfici da vicino</h3>
        <ul>
          <li>Nove corpi hanno mappe ad alta risoluzione: Luna, Marte, Terra, Mercurio, Cerere, Vesta, Europa, Encelado e Plutone. Avvicinati con la rotella, premi «Superficie» nella scheda oppure scegli un luogo dall'elenco.</li>
          <li>Il dettaglio si scarica dai server NASA e USGS mentre guardi, quindi serve internet. Senza rete resta la mappa di base.</li>
          <li>Da vicino la vista segue il suolo e mette il nord in alto. Se la zona è al buio, «Luce uniforme» la rischiara.</li>
          <li>Negli altri sette corpi le fotografie sono stese su una sfera: i rilievi non sporgono e le ombre sono quelle del momento dello scatto.</li>
        </ul>
        <h3>Il rilievo di Luna e Marte</h3>
        <ul>
          <li>Montagne, crateri e canyon hanno le altezze misurate dalle sonde. «Inclinazione» abbassa lo sguardo verso l'orizzonte; con il mouse trascina tenendo premuto il tasto destro, sul telefono sposta due dita in su o in giù, o ruotale per girare.</li>
          <li>«Luce radente» porta il tempo a quando il Sole è basso su quel punto e le ombre si allungano. L'immagine si schiarisce un po', come fa l'occhio.</li>
          <li>«Reale» rispetta le proporzioni. × 2 e × 4 ingrandiscono solo le altezze, per leggere meglio le pendenze.</li>
          <li>Tastiera: <kbd>Pag su</kbd> e <kbd>Pag giù</kbd> per inclinare, <kbd>Q</kbd> ed <kbd>E</kbd> per girare.</li>
        </ul>
        <h3>Galassie e buchi neri</h3>
        <ul>
          <li>«Galassie» apre la Via Lattea in 3D. Ci arrivi anche dal sistema solare: continua ad allontanarti con la rotella oltre il limite.</li>
          <li>La Via Lattea è ricostruita dalle misure: nessuno l'ha mai fotografata da fuori. I bracci vicini seguono distanze misurate, il lato oltre il centro è prolungato.</li>
          <li>«Buchi neri» mostra le due fotografie vere, di Sagittarius A* e M87*, e una simulazione in cui girare attorno a un buco nero con il suo disco di gas.</li>
          <li>«Galassie», dentro il pannello, mostra nove galassie vicine da girare in 3D. Sono ricostruzioni dalle caratteristiche osservate; la foto vera di Hubble è accanto.</li>
          <li>«Mappa» mette la Via Lattea al centro e le galassie alla loro distanza. Le distanze sono in scala, le galassie sono ingrandite. Tocca un nome per visitarla. I punti piccoli sono le altre galassie di un catalogo, fino a 40 milioni di anni luce.</li>
          <li>Per tornare: «Sistema solare» in alto, oppure avvicinati al Sole fino in fondo.</li>
        </ul>
        <h3>Trovare qualcosa</h3>
        <ul>
          <li>«Cerca», o il tasto <kbd>/</kbd>, trova insieme corpi, luoghi ed eventi. Puoi scrivere più parole: «voyager nettuno», «eclissi 2027», «geminidi». <kbd>Invio</kbd> apre il primo risultato.</li>
          <li>In Corpi ed Eventi tocca una voce per aprirla: quella precedente si chiude da sola.</li>
        </ul>
        <h3>Le viste</h3>
        <ul>
          <li><b>Eventi</b>: sciami di meteore, eclissi, ombre delle lune su Giove, incontri storici delle sonde e asteroidi in avvicinamento. Tocca una riga per andare nel posto e nel momento giusti.</li>
          <li><b>Confronto</b>: i corpi affiancati nella stessa scala.</li>
          <li><b>Viaggi fra pianeti</b>, in «Eventi»: quando partire per Marte o per un altro pianeta, con la rotta e il diagramma dei costi. Tocca il diagramma per provare altre date.</li>
          <li><b>Percorso sulla Terra</b>, fra le eclissi di Sole in «Eventi»: la fascia dove l'eclisse è totale, sulla carta, e gli orari dal tuo luogo.</li>
          <li><b>Cielo</b>: che cosa si vede dalla tua città, con pianeti, costellazioni e passaggi della ISS. La posizione resta sul dispositivo.</li>
          <li><b>Punta il cielo</b>, dentro «Cielo»: orienta il telefono e vedi che cosa c'è in quella direzione, con pianeti, sonde e galassie. Se la direzione non torna, trascina di lato per correggere la bussola. Sul computer si trascina.</li>
        </ul>
        <h3>Tastiera</h3>
        <ul>
          <li><kbd>Spazio</kbd> pausa, <kbd>,</kbd> e <kbd>.</kbd> velocità, <kbd>R</kbd> inverte il tempo, <kbd>N</kbd> torna ad adesso.</li>
          <li><kbd>0</kbd> Sole, da <kbd>1</kbd> a <kbd>9</kbd> i pianeti da Mercurio a Plutone, <kbd>Home</kbd> vista generale.</li>
          <li>Frecce per girare la vista, <kbd>+</kbd> e <kbd>-</kbd> per la distanza.</li>
        </ul>
        <h3>Perché vedo dei puntini</h3>
        <p>Le proporzioni sono vere. Se il Sole fosse un pallone di 22 cm, la Terra sarebbe una sferetta di 2 mm a 24 metri di distanza: da lontano non si vedrebbe nulla. I puntini segnano dove si trovano i corpi e lasciano il posto alla sfera reale quando ti avvicini. In Mostra puoi ingrandire tutti i corpi della stessa misura.</p>
        <h3>Assi</h3>
        <p>La metà gialla dell'asse indica il polo nord secondo la convenzione dell'Unione astronomica internazionale, la riga chiara è l'equatore.</p>
        <h3>Quanto sono precise le posizioni</h3>
        <ul>
          <li>Terra, Luna e lune galileiane di Giove: teorie precise, con errori sotto 0,05 gradi. Da qui vengono le eclissi.</li>
          <li>Date sulle traiettorie: ricavate dalla stessa orbita disegnata. Per le lune indicano il prossimo passaggio; per date lontane dalla tua sono indicative.</li>
          <li>Altri pianeti: elementi JPL validi dal 1800 al 2050, con errori sotto 0,2 gradi.</li>
          <li>Altre lune principali: agganciate alle effemeridi JPL Horizons. Per le lune minori l'orbita è quella vera, il punto in cui si trovano oggi è indicativo.</li>
          <li>Satelliti artificiali: modello SGP4 con dati CelesTrak, validi entro 30 giorni.</li>
          <li>Comete: orbite JPL con perielio tra il 2019 e il 2035.</li>
          <li>Asteroidi: orbite JPL. I nove passaggi più interessanti seguono la traiettoria calcolata da Horizons; gli altri sono solo in elenco.</li>
          <li>Sonde: rotte JPL Horizons, con errori sotto 60.000 km in viaggio e circa 150 km presso i pianeti. Per quelle in uscita dal sistema solare, dopo il 2030 la rotta è prolungata con il calcolo.</li>
          <li>Sciami di meteore: data, direzione e velocità sono quelle osservate (IMO), il numero all'ora è un modello indicativo.</li>
        </ul>
        <p>Quando il tempo corre troppo, i corpi più rapidi spariscono: farebbero più di un quinto di giro a ogni fotogramma.</p>
        <h3>Superfici</h3>
        <p>Sole, pianeti e Luna usano le mappe di Solar System Scope (CC BY 4.0), basate su immagini NASA. Le lune maggiori, Plutone, Cerere, Vesta e Bennu usano mappe ricavate dalle foto delle sonde (NASA/JPL e autori di Stellarium, CC BY 4.0). Dove nessuna sonda ha fotografato, per esempio Eris e Haumea, la superficie è inventata: la scheda lo segnala. Satelliti artificiali e sonde sono modelli semplificati in scala.</p>
        <button className="btn main" onClick={onClose}>Ho capito</button>
      </div>
    </dialog>
  );
}
