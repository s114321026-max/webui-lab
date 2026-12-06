"""地理計算：兩個經緯度之間的距離"""
import math

EARTH_RADIUS_M = 6_371_000  # 地球平均半徑（公尺）


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """用 Haversine 公式算兩點在地球表面的距離（公尺）

    地球是球面，不能直接用平面的畢氏定理，Haversine 公式就是球面上的距離公式。
    """
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)

    a = math.sin(d_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    return 2 * EARTH_RADIUS_M * math.asin(math.sqrt(a))
