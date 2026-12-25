# FRAETECH.GITHUB.IO
Vous trouverez sur [ce site](https://fraetech.github.io/) chaque semaine plusieurs cartes répertoriant toutes les modifications des antennes-relais déclarées par les opérateurs de téléphonie mobile auprès de l’Agence Nationale des Fréquences (ANFR), en France.

## Structure du dépôt
```
/                     hebdo (page par défaut) : index.html, historique.html, …
├── css/              styles.css (page hebdo) · popup.css (popup + azimuts, partagé hebdo/mensu)
├── js/
│   ├── shared/       code commun : config.js (opérateurs, libellés), html.js, azimuth.js, popup.js (rendu du popup)
│   ├── hebdo/        app.js, dataStore.js, … + adapter.js (CSV hebdo → modèle de popup)
│   └── mensu/        map.js + adapter.js (diff.json mensuel → modèle de popup)
├── mensu/            page mensuelle : index.html, css/style.css, diff.json
├── icons/  files/    ressources et données (hebdo)
```
Le popup est rendu par `js/shared/popup.js` à partir d'un « modèle » décrit en tête de ce fichier ;
chaque projet n'a qu'un adaptateur à maintenir.

## Description
Sur la carte, toutes les technologies sont représentées (de la 2G à la 5G) ainsi que tous les opérateurs, en fonction des modifications déclarées chaque semaine.

Vous pouvez filtrer les données par :
- **Technologie** (2G, 3G, 4G, 5G, ...) ;
- **Fréquence** (700 MHz, 1800 MHz, 3500 MHz, ...) ;
- **Opérateur** (Orange, SFR, Bouygues, Free, ...) ;
- **Action** (Ajout d’un site, activation, suppression, ...)
- **Zone Blanche** (sites faisant partie du dispositif de couverture ciblée du *New Deal Mobile*) ;
- **Sites neufs** (un site activé pour la toute première fois).

### Icônes utilisées
*La couleur de l’icône change selon l’opérateur !*

- **Activation déclarée en avance** : l’opérateur a indiqué qu’une fréquence/un site allait être activé à une date future (par "site", comprendre "station de base") ;
<img src="https://fraetech.github.io/icons/byt_aav.svg" alt="Activation déclarée en avance" width="128">

- **Ajout site/fréquence** : ajout d’une fréquence sur un site existant ou déclaration d’un nouveau site ;
<img src="https://fraetech.github.io/icons/byt_ajo.svg" alt="Ajout site/fréquence" width="128">

- **Ajout et activation en même temps** (AJA) : un site ou une fréquence a été ajouté et activé lors de la même déclaration ;
<img src="https://fraetech.github.io/icons/byt_aja.svg" alt="Ajout et activation (AJA)" width="128">

- **Ajout et activation en même temps (rattrapage)** (AJR) : même chose que l’AJA, mais déclaré en rattrapage d’une activation déjà effective ;
<img src="https://fraetech.github.io/icons/byt_ajr.svg" alt="Ajout et activation rattrapage (AJR)" width="128">

- **Activation site/fréquence** : activation d’une fréquence sur un site existant ou activation d’un nouveau site ;
<img src="https://fraetech.github.io/icons/byt_all.svg" alt="Activation site/fréquence" width="128">

- **Activation (rattrapage)** (ART) : activation déclarée en rattrapage d’une mise en service déjà effective ;
<img src="https://fraetech.github.io/icons/byt_art.svg" alt="Activation rattrapage (ART)" width="128">

- **Changement d’adresse du support** : l’adresse ANFR du site concerné a changé ;
<img src="https://fraetech.github.io/icons/byt_cha.svg" alt="Changement d’adresse" width="128">

- **Changement de hauteur du support** : la hauteur déclarée à l’ANFR a été modifiée ;
<img src="https://fraetech.github.io/icons/byt_chh.svg" alt="Changement de hauteur du support" width="128">

- **Changement de numéro du support** : le numéro de support ANFR a été modifié (souvent synonyme de modification de hauteur, de type de support, ou arrivée prochaine d’un nouvel opérateur) ;
<img src="https://fraetech.github.io/icons/byt_chi.svg" alt="Changement de numéro du support" width="128">

- **Changement de position du support (coordonnées GPS)** : les coordonnées GPS du site ont changé ;
<img src="https://fraetech.github.io/icons/byt_chl.svg" alt="Changement de position" width="128">

- **Changement du propriétaire du support** : le propriétaire déclaré à l’ANFR a été modifié ;
<img src="https://fraetech.github.io/icons/byt_chp.svg" alt="Changement du propriétaire du support" width="128">

- **Changement de type du support** : le type de support déclaré à l’ANFR a été modifié ;
<img src="https://fraetech.github.io/icons/byt_cht.svg" alt="Changement de type du support" width="128">

- **Extinction site/fréquence** : une fréquence (ou un site entier) a été éteint ;
<img src="https://fraetech.github.io/icons/byt_ext.svg" alt="Extinction site/fréquence" width="128">

- **Suppression site/fréquence** : une fréquence (ou un site entier) a été supprimé ;
<img src="https://fraetech.github.io/icons/byt_sup.svg" alt="Suppression site/fréquence" width="128">

- **Plusieurs actions à la fois** ;
<img src="https://fraetech.github.io/icons/byt.svg" alt="Plusieurs actions" width="128">
### Popups et options
En cliquant sur une icône, un popup affiche le détail de la modification :
- Le **numéro de support** *(+ un lien vers data.anfr.fr)* ;
- Un **lien vers Cartoradio** ;
- Un **lien vers Google Maps** ;
- Une **option de partage** pour envoyer la modif à votre fan d'antenne préféré ;
- Un lien vers le *très bon* site [RNC Mobile](https://rncmobile.net/) (pour Free Mobile, Telco OI ou Free Caraïbes).

On retrouve aussi l’adresse du site, le détail de(s) modification(s), le type de support, sa hauteur et son propriétaire.

### Recherche et historique
- Utilisez la loupe (sous le +/-) pour chercher une adresse, un numéro de support ou une antenne précise.
- La date de la mise à jour en cours est indiquée dans le popup qui s’affiche à l’arrivée sur le site.
- Pour les modifications plus anciennes, rendez-vous dans l’[historique](https://fraetech.github.io/historique).
- Il existe aussi des cartes propres à chacun des 4 grands opérateurs de France métropolitaine :
  - [Bouygues Telecom](https://fraetech.github.io/bouygues)
  - [Free Mobile](https://fraetech.github.io/free) (inclut Telco OI, Free Caraïbes)
  - [Orange](https://fraetech.github.io/orange)
  - [SFR](https://fraetech.github.io/sfr) (inclut SRR)

## Code source
Oui, le code est dispo !
- Le *front* est sur [ce repo](https://github.com/fraetech/fraetech.github.io) (où vous êtes en ce moment-même d'ailleurs)
- Le *back* est par ici -> [anfr_hebdo](https://github.com/fraetech/anfr_hebdo)

## Contribuer
Tout dépend du type de contribution :
- **Remonter un bug / suggestion** -> utilisez le menu "Issues".
- **Modifier le code source** -> *fork*, modif, *pull request*, comme d'hab.

## Licence
Le projet est sous la licence [GNU GPL-v3](./LICENSE). Consultez le fichier LICENSE pour plus de détails.

## Contact
Pour toute autre raison, vous pouvez me joindre via :
- Mes réseaux (Bluesky, Mastodon, Discord, et consorts...)
- Ou par mail : [fraetech@free.fr](mailto:fraetech@free.fr)

Bonne visite, et n’hésitez pas à partager la bonne adresse si elle vous a rendu service !

## Avancé
Pour les plus curieux, je mets aussi à disposition les fichiers CSV bruts utilisés par le site et générés à chaque MAJ ANFR (généralement le jeudi apm, parfois le vendredi midi, plus rarement le lundi (quand une MAJ a été sautée pour x ou y raison)).
Ils contiennent les différences entre la publication de la semaine x et la semaine x-1, avec un fichier par grand opérateur français et un fichier global qui regroupe toutes les modifs (y compris DROM/COM).

Les fichiers sont disponibles aux adresses suivantes :
- [Index](https://fraetech.github.io/files/hebdo/index.csv) (toutes les modifs)
- [Bouygues Telecom](https://fraetech.github.io/files/hebdo/bouygues.csv)
- [Free Mobile](https://fraetech.github.io/files/hebdo/free.csv) (inclut Telco OI, Free Caraïbes)
- [Orange](https://fraetech.github.io/files/hebdo/orange.csv)
- [SFR](https://fraetech.github.io/files/hebdo/sfr.csv) (inclut SRR)

Je propose également des CSV des mises à jour sur un mois ou sur un trimestre, je vous conseille d'aller regarder dans [la partie files de la branche main](https://github.com/fraetech/fraetech.github.io/tree/main/files) ce qui vous intéresse.

Le header, commun aux fichiers est le suivant :
```id_support,operateur,action,technologie,adresse,code_insee,coordonnees,type_support,hauteur_support,proprietaire_support,date_activ,is_zb,is_new```

### Description des champs
- `id_support` : identifiant ANFR du support *(int)*
- `operateur` : opérateur concerné par la modif *(str)*
- `action` : action réalisée *(str)* :
  - AAV = déclaration en avance
  - AJO = ajout site/fréquence
  - AJA = ajout et activation en même temps
  - AJR = ajout et activation en même temps (rattrapage)
  - ACT = activation site/fréquence
  - ART = activation (rattrapage)
  - CHA = changement d’adresse support
  - CHH = changement hauteur support
  - CHI = changement support id
  - CHL = changement coordonnées GPS
  - CHP = changement propriétaire support
  - CHT = changement type support
  - EXT = extinction site/fréquence
  - SUP = suppression site/fréquence
- `technologie` : fréquence(s) concernée(s) *(str)*
- `adresse` : adresse concaténée avec CP et ville *(str)*
- `code_insee` : code INSEE de la commune *(int)*
- `coordonnees` : latitude/longitude du site *(str)*
- `type_support` : type de support (déjà traduit de l’ANFR, parce que je suis sympa) *(str)*
- `hauteur_support` : hauteur en mètres du support *(str)*
- `proprietaire_support` : propriétaire du support *(str)*
- `date_activ` : surtout utile pour les AAV, date prévue d’activation *(YYYY-MM-DD)*
- `is_zb` : le site fait partie (True) ou non (False) du dispositif **New Deal Mobile** *(bool)*
- `is_new` : site neuf (True, première activation) ou non (False) *(bool)*

Voili voilou :))