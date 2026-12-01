/* Identité visuelle et médias du site.
   Pour afficher de VRAIES photos ou une vidéo de train :
   1. déposez les fichiers dans le dossier  frontend/img/hero/  (photos horizontales, environ 1920 x 800 px, moins de 400 Ko chacune ; vidéo mp4 de moins de 10 Mo)
   2. adaptez les noms ci-dessous. Les fichiers absents sont ignorés : le site affiche alors le dessin de train par défaut.
   Utilisez uniquement des images dont vous avez le droit (médiathèque ONCF / IFF, ou images sous licence libre avec mention dans « credits »). */
window.PF = window.PF || {};
PF.BRAND = {
  nom: 'ONCF | IFF',
  nomCourt: 'IFF', // affiché à côté du logo ONCF quand un logo est présent
  sousTitre: 'Plateforme de pilotage du plan de formation',
  logos: ['img/logo-oncf.png'] // logos affichés à la place des trois traits
};
PF.MEDIAS = {
  video: 'img/hero/train.mp4', // page de connexion : vidéo de 10 s en boucle
  fixe: 'img/hero/train.jpg', // bandeaux des pages intérieures : image fixe (comme le site de l'IFF)
  photos: ['img/hero/photo-1.jpg', 'img/hero/photo-2.jpg', 'img/hero/photo-3.jpg', 'img/hero/photo-4.jpg'],
  intervalle: 7000, // durée d'affichage de chaque photo, en millisecondes
  credits: '' // exemple : 'Wikimedia Commons (CC BY-SA), ONCF' : s'affiche en pied de page
};