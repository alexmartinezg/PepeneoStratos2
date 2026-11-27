<?php
$action = $_GET['op'];
switch ($action) {
    case 'getVentas':
        echo file_get_contents("sources/ordenes.json");
        break;
    case 'getDetalle':
        echo file_get_contents("sources/detalle.json");
        break;
    default:
        echo 'default selecetd';
            break;
}
?>